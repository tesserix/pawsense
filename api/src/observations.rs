use crate::pets::{Accounts, Owner};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::post,
};
use base64::{Engine, engine::general_purpose::STANDARD};
use image::{ImageFormat, ImageReader};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::process::Stdio;
use std::{env::var, io::Cursor, time::Duration};
use tokio::{io::AsyncWriteExt, process::Command, sync::Semaphore};
use uuid::Uuid;

static AGENTS: Semaphore = Semaphore::const_new(2);

const UNAVAILABLE: StatusCode = StatusCode::SERVICE_UNAVAILABLE;
const INVALID: StatusCode = StatusCode::UNPROCESSABLE_ENTITY;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Clip {
    consent: bool,
    processing: String,
    duration_ms: u32,
    frames: Vec<String>,
}

#[derive(Serialize)]
struct Reading {
    observation: &'static str,
    interpretation: &'static str,
    alternative: &'static str,
    next_step: &'static str,
}

fn interpret(species: &str, cue: &str) -> Reading {
    match (species, cue) {
        ("dog", "play_bow") => Reading {
            observation: "The front legs appear lowered while the hindquarters stay raised.",
            interpretation: "This can be a play invitation, especially with loose movement.",
            alternative: "A stretch can look similar. A still frame cannot confirm excitement.",
            next_step: "Give the dog room and see whether it chooses to approach again.",
        },
        ("cat", "upright_tail") => Reading {
            observation: "The cat appears to approach with an upright tail and relaxed posture.",
            interpretation: "This can be a social greeting or curiosity.",
            alternative: "A familiar routine or anticipation of food could also explain it.",
            next_step: "Pause and let the cat choose whether to come closer.",
        },
        ("dog" | "cat", "retreat") => Reading {
            observation: "The pet appears to move away with a lowered body.",
            interpretation: "Creating distance can suggest uncertainty or discomfort.",
            alternative: "The pet may simply be leaving. The trigger is unclear.",
            next_step: "Give the pet space. Ask a veterinarian about sudden or persistent changes.",
        },
        _ => Reading {
            observation: "The available frames do not show a clear sequence of cues.",
            interpretation: "Inconclusive. The pet’s feelings cannot be established.",
            alternative: "The camera angle or gaps between frames may hide important movement.",
            next_step: "Observe from a safe distance. Consult a veterinarian if concerned.",
        },
    }
}

fn valid_frame(encoded: &str) -> bool {
    if encoded.len() > 110_000 {
        return false;
    }
    let Ok(bytes) = STANDARD.decode(encoded) else {
        return false;
    };
    let reader = ImageReader::with_format(Cursor::new(&bytes), ImageFormat::Jpeg);
    matches!(reader.into_dimensions(), Ok((16..=384, 16..=384)))
        && image::load_from_memory_with_format(&bytes, ImageFormat::Jpeg).is_ok()
}

pub fn routes() -> Router<Accounts> {
    Router::new()
        .route("/v1/pets/{id}/observations", post(observe))
        .layer(tower_http::limit::RequestBodyLimitLayer::new(700_000))
}

async fn observe(
    State(state): State<Accounts>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(clip): Json<Clip>,
) -> Result<Json<Reading>, StatusCode> {
    let mut tx = owner.transaction(&state.pool).await?;
    let species: String = sqlx::query_scalar("SELECT species FROM pets WHERE id=$1")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| UNAVAILABLE)?
        .ok_or(StatusCode::NOT_FOUND)?;
    tx.rollback().await.map_err(|_| UNAVAILABLE)?;
    if !clip.consent || clip.processing != "india-v1" {
        return Err(INVALID);
    }
    if !(1..=30000).contains(&clip.duration_ms) || clip.frames.len() != 6 {
        return Err(INVALID);
    }
    let _permit = AGENTS.try_acquire().map_err(|_| UNAVAILABLE)?;
    let frames = tokio::task::spawn_blocking(move || {
        clip.frames
            .iter()
            .all(|f| valid_frame(f))
            .then_some(clip.frames)
    })
    .await
    .map_err(|_| UNAVAILABLE)?
    .ok_or(INVALID)?;
    let mut tx = owner.transaction(&state.pool).await?;
    let reserved: bool = sqlx::query_scalar("SELECT reserve_observation()")
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| UNAVAILABLE)?;
    if !reserved {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    tx.commit().await.map_err(|_| UNAVAILABLE)?;
    let cue = gateway(owner.id(), &species, frames)
        .await
        .map_err(|_| UNAVAILABLE)?;
    Ok(Json(interpret(&species, &cue.cue)))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Cue {
    cue: String,
}

async fn gateway(
    owner: Uuid,
    species: &str,
    frames: Vec<String>,
) -> Result<Cue, Box<dyn std::error::Error>> {
    let url = "https://tesserix-platform-agents.auth.ap-south-1.amazoncognito.com/oauth2/token";
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(19))
        .build()?;
    let grant: Value = client
        .post(url)
        .timeout(Duration::from_secs(4))
        .basic_auth(
            var("PAWSENSE_GATEWAY_CLIENT")?,
            Some(var("PAWSENSE_GATEWAY_SECRET")?),
        )
        .form(&[
            ("grant_type", "client_credentials"),
            ("scope", "agentgateway/invoke"),
        ])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    let token = grant["access_token"].as_str().ok_or("missing token")?;
    // Bind the ADK tenant to the verified owner, never a field supplied by the app.
    let mut child = Command::new("/usr/local/bin/python")
        .args(["-B", "/observation_agent.py"])
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;
    let input = json!({"owner": owner, "species": species, "frames": frames, "token": token});
    let mut pipe = child.stdin.take().ok_or("missing agent input")?;
    pipe.write_all(&serde_json::to_vec(&input)?).await?;
    drop(pipe);
    let output = child.wait_with_output().await?;
    if !output.status.success() {
        let reason = match output.status.code() {
            Some(10) => "gateway",
            Some(11) => "envelope",
            Some(12) => "refusal_or_tool",
            Some(13) => "truncated",
            Some(14) => "incomplete",
            Some(15) => "empty",
            Some(16) => "invalid_cue",
            Some(17) => "runner",
            Some(18) => "species_mismatch",
            _ => "process",
        };
        eprintln!("observation_failed reason={reason}");
        return Err("agent unavailable".into());
    }
    Ok(serde_json::from_slice(&output.stdout)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accept_only_bounded_decodable_jpegs() {
        for width in [15, 16, 384, 385] {
            let image = image::DynamicImage::new_rgb8(width, 64);
            let mut bytes = Cursor::new(Vec::new());
            image.write_to(&mut bytes, ImageFormat::Jpeg).unwrap();
            let frame = STANDARD.encode(bytes.into_inner());
            assert_eq!(valid_frame(&frame), (16..=384).contains(&width));
        }
        assert!(!valid_frame(&STANDARD.encode(b"not a jpeg")));
    }

    #[test]
    fn only_accept_a_complete_single_cue() {
        let valid = r#"{"cue":"play_bow"}"#;
        assert_eq!(serde_json::from_str::<Cue>(valid).unwrap().cue, "play_bow");
        for text in ["invalid", "{}", r#"{"cue":"play_bow","diagnosis":"x"}"#] {
            assert!(serde_json::from_str::<Cue>(text).is_err());
        }
    }

    #[test]
    fn unsafe_or_wrong_species_cues_abstain() {
        for cue in ["play_bow", "unknown", "diagnose", ""] {
            assert!(
                interpret("cat", cue)
                    .interpretation
                    .contains("Inconclusive")
            );
        }
        assert!(interpret("dog", "play_bow").alternative.contains("stretch"));
        assert!(
            interpret("cat", "upright_tail")
                .alternative
                .contains("food")
        );
    }
}
