use crate::observations::{gateway, valid_frame};
use crate::pets::{Accounts, Owner};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::post,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::time::Duration;
use tokio::sync::Semaphore;
use uuid::Uuid;

const INVALID: StatusCode = StatusCode::UNPROCESSABLE_ENTITY;
const BUSY: StatusCode = StatusCode::SERVICE_UNAVAILABLE;
static CHAT: Semaphore = Semaphore::const_new(2);
static SEARCH: Semaphore = Semaphore::const_new(6);

pub fn routes() -> Router<Accounts> {
    Router::new()
        .route("/v1/pets/{id}/vet-chat", post(chat))
        .route("/v1/vets", post(vets))
        .layer(tower_http::limit::RequestBodyLimitLayer::new(124_000))
}

async fn reserve(owner: &Owner, state: &Accounts, kind: &str) -> Result<(), StatusCode> {
    let mut tx = owner.transaction(&state.pool).await?;
    let ok: bool = sqlx::query_scalar("SELECT reserve_care($1)")
        .bind(kind)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| BUSY)?;
    if !ok {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    tx.commit().await.map_err(|_| BUSY)
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Answer {
    question: String,
    text: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Intake {
    consent: bool,
    answers: Vec<Answer>,
    photo: Option<String>,
}

async fn chat(
    State(state): State<Accounts>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(intake): Json<Intake>,
) -> Result<Json<Value>, StatusCode> {
    let mut tx = owner.transaction(&state.pool).await?;
    let species: String = sqlx::query_scalar("SELECT species FROM pets WHERE id=$1")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| BUSY)?
        .ok_or(StatusCode::NOT_FOUND)?;
    tx.rollback().await.map_err(|_| BUSY)?;
    if !intake.consent || !(1..=4).contains(&intake.answers.len()) {
        return Err(INVALID);
    }
    for (i, a) in intake.answers.iter().enumerate() {
        if (a.question == "start") != (i == 0)
            || a.question.len() > 16
            || a.text.trim().is_empty()
            || a.text.chars().count() > 700
            || a.text.chars().any(char::is_control)
        {
            return Err(INVALID);
        }
    }
    let _permit = CHAT.try_acquire().map_err(|_| BUSY)?;
    let frames: Vec<_> = intake.photo.into_iter().collect();
    if !frames.iter().all(|f| valid_frame(f)) {
        return Err(INVALID);
    }
    reserve(&owner, &state, "chat").await?;
    let input = json!({"species":species,"answers":intake.answers,"frames":frames});
    gateway(owner.id(), input, "/vet_agent.py")
        .await
        .map(Json)
        .map_err(|_| BUSY)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Search {
    lat: Option<f64>,
    lng: Option<f64>,
    area: Option<String>,
    emergency: Option<bool>,
}

impl Search {
    fn query(self) -> Result<(&'static str, Value), StatusCode> {
        let urgent = self.emergency.unwrap_or(false);
        let term = if urgent {
            "emergency veterinary hospital"
        } else {
            "veterinary clinic"
        };
        match (self.lat, self.lng, self.area) {
            (Some(lat), Some(lng), None) if lat.abs() <= 90.0 && lng.abs() <= 180.0 => {
                let circle = json!({"center":{"latitude":lat,"longitude":lng},"radius":30000});
                if urgent {
                    Ok((
                        "searchText",
                        json!({"textQuery":term,"locationBias":{"circle":circle},"openNow":true,
                            "includedType":"veterinary_care","strictTypeFiltering":true}),
                    ))
                } else {
                    Ok((
                        "searchNearby",
                        json!({"includedTypes":["veterinary_care"],"rankPreference":"DISTANCE",
                            "maxResultCount":20,"locationRestriction":{"circle":circle}}),
                    ))
                }
            }
            (None, None, Some(area)) if (2..=80).contains(&area.trim().chars().count()) => Ok((
                "searchText",
                json!({"textQuery":format!("{term} in {area}"),"includedType":"veterinary_care",
                    "strictTypeFiltering":true,"openNow":urgent}),
            )),
            _ => Err(INVALID),
        }
    }
}

async fn vets(
    State(state): State<Accounts>,
    owner: Owner,
    Json(search): Json<Search>,
) -> Result<Json<Value>, StatusCode> {
    let (method, body) = search.query()?;
    let key = std::env::var("PAWSENSE_PLACES").map_err(|_| BUSY)?;
    let _permit = SEARCH.try_acquire().map_err(|_| BUSY)?;
    reserve(&owner, &state, "places").await?;
    let mask = concat!(
        "places.id,places.displayName,places.formattedAddress,places.location,",
        "places.rating,places.userRatingCount,places.internationalPhoneNumber,",
        "places.currentOpeningHours.openNow,places.businessStatus,places.attributions"
    );
    let response = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|_| BUSY)?
        .post(format!("https://places.googleapis.com/v1/places:{method}"))
        .header("X-Goog-Api-Key", key)
        .header("X-Goog-FieldMask", mask)
        .json(&body)
        .send()
        .await
        .map_err(|_| BUSY)?;
    if !response.status().is_success() {
        eprintln!("places unavailable status={}", response.status());
        return Err(BUSY);
    }
    let result: Value = response.json().await.map_err(|_| BUSY)?;
    let mut places = result.get("places").cloned().unwrap_or(json!([]));
    places.as_array_mut().ok_or(BUSY)?.retain(|p| {
        p["businessStatus"] != "CLOSED_PERMANENTLY"
            && p["id"].is_string()
            && p["location"]["latitude"].is_number()
            && p["location"]["longitude"].is_number()
    });
    Ok(Json(places))
}
