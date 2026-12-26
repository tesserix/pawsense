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
        ("dog" | "cat" | "bird", "collapse_concern") => Reading {
            observation: "There may be a sudden loss of support without a clear recovery.",
            interpretation: "Possible collapse needs urgent veterinary attention.",
            alternative: "The camera angle can hide movement. These images cannot establish the cause.",
            next_step: "Call an emergency veterinarian now. Do not wait to record another clip.",
        },
        ("cat" | "bird", "breathing_concern") => Reading {
            observation: "Breathing appears effortful with the mouth or beak open.",
            interpretation: "Difficulty breathing can be an emergency.",
            alternative: "A short clip cannot measure breathing or rule out serious illness.",
            next_step: "Contact an emergency veterinarian now. Minimize handling and keep the area quiet.",
        },
        ("dog" | "cat", "limping") => Reading {
            observation: "Weight appears uneven across several steps.",
            interpretation: "Your pet may be avoiding pressure on a limb.",
            alternative: "Uneven ground or the angle of the camera can change how a step looks.",
            next_step: "Limit activity and contact a vet today. Seek urgent care if your pet cannot bear weight.",
        },
        ("dog", "rolling") => Reading {
            observation: "The dog appears to roll onto its side or back and rub against the ground.",
            interpretation: "Dogs sometimes do this during play or when exploring a scent.",
            alternative: "Itching can look similar. Rolling alone cannot tell us how the dog feels.",
            next_step: "Check the surface for hazards. If rubbing keeps happening or the skin looks sore, contact a vet.",
        },
        ("dog", "sniffing") => Reading {
            observation: "The nose follows a path close to the ground.",
            interpretation: "The dog may be exploring a scent.",
            alternative: "Looking for dropped food can look similar.",
            next_step: "Allow time to explore while keeping unknown food and chemicals out of reach.",
        },
        ("dog", "scratching") => Reading {
            observation: "A hind foot appears to scratch the skin or ear repeatedly.",
            interpretation: "This may be a response to irritation.",
            alternative: "A brief scratch can also be routine grooming.",
            next_step: "Contact a vet if scratching persists or you notice redness, sores or head shaking.",
        },
        ("cat", "kneading") => Reading {
            observation: "The front paws appear to press down in turn.",
            interpretation: "Cats often knead a soft surface before settling.",
            alternative: "A change of footing can resemble kneading.",
            next_step: "Offer a soft blanket and let your cat decide whether to stay.",
        },
        ("cat", "grooming") => Reading {
            observation: "The cat appears to lick its fur repeatedly.",
            interpretation: "This may be ordinary coat care.",
            alternative: "Repeated attention to one area can also accompany discomfort.",
            next_step: "Ask a vet about a sudden change, missing fur or irritated skin.",
        },
        ("cat", "defensive") => Reading {
            observation: "The cat appears tense with flattened ears and a low or arched body.",
            interpretation: "The cat may need distance.",
            alternative: "Discomfort or a sudden noise can also interrupt normal movement.",
            next_step: "Stop reaching toward the cat and leave an escape route. Seek vet advice for sudden changes.",
        },
        ("bird", "preening") => Reading {
            observation: "The beak appears to move through the feathers in a controlled sequence.",
            interpretation: "This may be routine feather care.",
            alternative: "Repeated pulling at one spot can look similar.",
            next_step: "Ask an avian vet about damaged feathers, bare patches or a sudden change.",
        },
        ("bird", "foraging") => Reading {
            observation: "The bird appears to search and pick at the surface.",
            interpretation: "This could be foraging or exploration.",
            alternative: "Picking at an object does not confirm the bird is eating.",
            next_step: "Check actual food intake. Promptly call an avian vet if appetite drops.",
        },
        ("bird", "stretching") => Reading {
            observation: "A wing and leg extend before the bird returns to balance.",
            interpretation: "This may be a routine stretch.",
            alternative: "A wing that stays low or trouble balancing deserves attention.",
            next_step: "Observe without handling. Contact an avian vet promptly if the bird cannot perch normally.",
        },
        ("bird", "fluffed_low") => Reading {
            observation: "Feathers appear puffed while the bird stays low and inactive.",
            interpretation: "Birds can hide signs of illness. This combination warrants prompt advice.",
            alternative: "Resting can look similar. Images cannot establish whether the bird is well.",
            next_step: "Call an avian vet now. Trouble breathing or inability to perch needs emergency care.",
        },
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

pub(crate) fn valid_frame(encoded: &str) -> bool {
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
    let input = json!({"species": species, "frames": frames});
    let cue: Cue = gateway(owner.id(), input, "/observation_agent.py")
        .await
        .map_err(|_| UNAVAILABLE)?;
    Ok(Json(interpret(&species, &cue.cue)))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Cue {
    cue: String,
}

pub(crate) async fn gateway<T: serde::de::DeserializeOwned>(
    owner: Uuid,
    mut input: Value,
    script: &'static str,
) -> Result<T, Box<dyn std::error::Error>> {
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
        .args(["-B", script])
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;
    input["owner"] = json!(owner);
    input["token"] = json!(token);
    if script == "/vet_agent.py"
        && let Ok(references) = var("PAWSENSE_REFERENCES")
    {
        input["pack"] = serde_json::from_str(&references)?;
    }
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
    fn species_guidance_and_safety_take_priority() {
        assert!(interpret("dog", "rolling").observation.contains("roll"));
        assert!(interpret("cat", "kneading").observation.contains("paws"));
        assert!(
            interpret("bird", "preening")
                .observation
                .contains("feathers")
        );
        for species in ["dog", "cat", "bird"] {
            assert!(
                interpret(species, "collapse_concern")
                    .next_step
                    .contains("emergency")
            );
        }
        assert!(
            interpret("bird", "breathing_concern")
                .next_step
                .contains("emergency")
        );
        assert!(
            interpret("bird", "rolling")
                .interpretation
                .contains("Inconclusive")
        );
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
