use axum::{
    Json, Router,
    extract::{FromRequestParts, Path, State},
    http::{StatusCode, request::Parts},
    routing::{get, put},
};
use chrono::NaiveDate;
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Postgres, Transaction};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct Accounts {
    pub pool: PgPool,
    pub issuer: String,
    pub client: String,
    pub keys: Arc<JwkSet>,
}

#[derive(Clone, Deserialize)]
struct Claims {
    sub: Uuid,
    token_use: String,
    scope: String,
    client_id: String,
}

pub(crate) struct Owner(Uuid);

impl FromRequestParts<Accounts> for Owner {
    type Rejection = StatusCode;

    async fn from_request_parts(parts: &mut Parts, state: &Accounts) -> Result<Self, StatusCode> {
        let denied = StatusCode::UNAUTHORIZED;
        let token = parts
            .headers
            .get("authorization")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or(denied)?;
        let kid = decode_header(token)
            .map_err(|_| denied)?
            .kid
            .ok_or(denied)?;
        let jwk = state.keys.find(&kid).ok_or(denied)?;
        let key = DecodingKey::from_jwk(jwk).map_err(|_| denied)?;
        let mut rules = Validation::new(Algorithm::RS256);
        rules.set_issuer(&[&state.issuer]);
        rules.leeway = 0;
        // Cognito access tokens bind the application through client_id.
        let claims = decode::<Claims>(token, &key, &rules)
            .map_err(|_| denied)?
            .claims;
        if claims.token_use != "access"
            || claims.client_id != state.client
            || !claims
                .scope
                .split_whitespace()
                .any(|scope| scope == "openid")
        {
            return Err(denied);
        }
        Ok(Self(claims.sub))
    }
}

const DB_ERROR: StatusCode = StatusCode::SERVICE_UNAVAILABLE;

impl Owner {
    pub(crate) fn id(&self) -> Uuid {
        self.0
    }

    pub(crate) async fn transaction(
        &self,
        pool: &PgPool,
    ) -> Result<Transaction<'static, Postgres>, StatusCode> {
        let mut tx = pool.begin().await.map_err(|_| DB_ERROR)?;
        sqlx::query("SELECT set_config('app.owner', $1, true)")
            .bind(self.0.to_string())
            .execute(&mut *tx)
            .await
            .map_err(|_| DB_ERROR)?;
        Ok(tx)
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Profile {
    name: String,
    species: String,
    breed: Option<String>,
    country: Option<String>,
    region: Option<String>,
    birth_date: Option<NaiveDate>,
    routines: Option<String>,
    characteristics: Option<String>,
    favorite: Option<String>,
    color: Option<String>,
}

#[derive(Serialize, sqlx::FromRow)]
struct Pet {
    id: Uuid,
    name: String,
    species: String,
    breed: Option<String>,
    country: Option<String>,
    region: Option<String>,
    birth_date: Option<NaiveDate>,
    routines: Option<String>,
    characteristics: Option<String>,
    favorite: Option<String>,
    color: Option<String>,
}

async fn list(State(s): State<Accounts>, owner: Owner) -> Result<Json<Vec<Pet>>, StatusCode> {
    let mut tx = owner.transaction(&s.pool).await?;
    let pets = sqlx::query_as::<_, Pet>("SELECT * FROM pets ORDER BY name, id")
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| DB_ERROR)?;
    tx.commit().await.map_err(|_| DB_ERROR)?;
    Ok(Json(pets))
}

#[derive(Deserialize)]
struct Country {
    #[serde(rename = "countryShortCode")]
    code: String,
    regions: Vec<Region>,
}

#[derive(Deserialize)]
struct Region {
    name: String,
}

fn valid_origin(country: Option<&str>, region: Option<&str>) -> bool {
    static COUNTRIES: std::sync::LazyLock<Vec<Country>> = std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!("../../mobile/locations/data.json"))
            .expect("bundled country and region catalog")
    });
    let Some(code) = country else {
        return region.is_none();
    };
    COUNTRIES.iter().any(|c| {
        c.code == code && region.is_none_or(|name| c.regions.iter().any(|r| r.name == name))
    })
}

async fn save(
    State(s): State<Accounts>,
    owner: Owner,
    id: Option<Path<Uuid>>,
    Json(p): Json<Profile>,
) -> Result<Json<Pet>, StatusCode> {
    if !(1..=80).contains(&p.name.trim().chars().count())
        || !matches!(p.species.as_str(), "dog" | "cat" | "bird")
        || !valid_origin(p.country.as_deref(), p.region.as_deref())
        || p.breed.as_ref().is_some_and(|b| b.chars().count() > 100)
        || p.favorite.as_ref().is_some_and(|x| x.chars().count() > 160)
        || !matches!(
            p.color.as_deref(),
            None | Some("rose" | "honey" | "mint" | "sky" | "lilac")
        )
        || p.birth_date
            .is_some_and(|d| d > chrono::Utc::now().date_naive())
    {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let mut tx = owner.transaction(&s.pool).await?;
    let sql = if id.is_some() {
        "UPDATE pets SET name=$1,species=$2,breed=$3,birth_date=$4,routines=$5,characteristics=$6,
         favorite=$7,color=$8,country=$9,region=$10 WHERE id=$11 RETURNING *"
    } else {
        "INSERT INTO pets(name,species,breed,birth_date,routines,characteristics,favorite,color,country,region)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *"
    };
    let mut query = sqlx::query_as::<_, Pet>(sql)
        .bind(p.name.trim())
        .bind(p.species)
        .bind(p.breed)
        .bind(p.birth_date)
        .bind(p.routines)
        .bind(p.characteristics)
        .bind(p.favorite)
        .bind(p.color)
        .bind(p.country)
        .bind(p.region);
    if let Some(Path(id)) = id {
        query = query.bind(id);
    }
    let pet = query
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| DB_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    tx.commit().await.map_err(|_| DB_ERROR)?;
    Ok(Json(pet))
}

async fn remove(
    State(s): State<Accounts>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, StatusCode> {
    let mut tx = owner.transaction(&s.pool).await?;
    let result = sqlx::query("DELETE FROM pets WHERE id=$1")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| DB_ERROR)?;
    tx.commit().await.map_err(|_| DB_ERROR)?;
    if result.rows_affected() == 0 {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

pub fn routes(state: Accounts) -> Router {
    Router::new()
        .route("/v1/account", get(account).put(setup))
        .route("/v1/pets", get(list).post(save))
        .route("/v1/pets/{id}", put(save).delete(remove))
        .layer(tower_http::limit::RequestBodyLimitLayer::new(8192))
        .merge(crate::observations::routes())
        .merge(crate::care::routes())
        .with_state(state)
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Account {
    username: String,
}

async fn account(State(s): State<Accounts>, owner: Owner) -> Result<Json<Account>, StatusCode> {
    let mut tx = owner.transaction(&s.pool).await?;
    let username = sqlx::query_scalar("SELECT username FROM accounts WHERE username IS NOT NULL")
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| DB_ERROR)?
        .ok_or(StatusCode::NO_CONTENT)?;
    tx.commit().await.map_err(|_| DB_ERROR)?;
    Ok(Json(Account { username }))
}

async fn setup(
    State(s): State<Accounts>,
    owner: Owner,
    Json(input): Json<Account>,
) -> Result<Json<Account>, StatusCode> {
    let username = input.username.trim();
    if !(3..=24).contains(&username.len())
        || username.starts_with('_')
        || !username
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_')
    {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let mut tx = owner.transaction(&s.pool).await?;
    let claim = sqlx::query(
        "INSERT INTO accounts(username) VALUES ($1)
         ON CONFLICT (owner_id) DO UPDATE SET username = excluded.username
         WHERE accounts.username IS NULL OR accounts.username = excluded.username",
    )
    .bind(username)
    .execute(&mut *tx)
    .await
    .map_err(
        |err| match err.as_database_error().and_then(|e| e.constraint()) {
            Some("accounts_username_unique") => StatusCode::CONFLICT,
            _ => DB_ERROR,
        },
    )?;
    if claim.rows_affected() == 0 {
        return Err(StatusCode::FORBIDDEN);
    }
    tx.commit().await.map_err(|_| DB_ERROR)?;
    Ok(Json(Account {
        username: username.to_owned(),
    }))
}
