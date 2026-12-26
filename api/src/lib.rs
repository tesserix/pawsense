mod budget;
mod care;
mod observations;
pub mod pets;
use axum::{Json, Router, http::StatusCode, routing::get, routing::post};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tower_http::{limit::RequestBodyLimitLayer, timeout::TimeoutLayer};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Species {
    Dog,
    Cat,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Clip {
    species: Species,
    duration_ms: u32,
}

#[derive(Serialize)]
struct Capabilities {
    analysis_available: bool,
}

async fn preflight(Json(clip): Json<Clip>) -> Result<Json<Capabilities>, StatusCode> {
    match clip.species {
        Species::Dog | Species::Cat if (5000..=30000).contains(&clip.duration_ms) => {
            Ok(Json(Capabilities {
                analysis_available: false,
            }))
        }
        _ => Err(StatusCode::UNPROCESSABLE_ENTITY),
    }
}

pub fn app() -> Router {
    Router::new()
        .route("/health", get(|| async { StatusCode::NO_CONTENT }))
        .route("/v1/recordings/preflight", post(preflight))
        .layer(RequestBodyLimitLayer::new(1024))
        .layer(TimeoutLayer::with_status_code(
            StatusCode::REQUEST_TIMEOUT,
            Duration::from_secs(5),
        ))
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    #[tokio::test]
    async fn clip_policy() {
        for (json, status) in [
            (r#"{"species":"dog","duration_ms":5000}"#, 200),
            (r#"{"species":"cat","duration_ms":30000}"#, 200),
            (r#"{"species":"cat","duration_ms":30001}"#, 422),
            (r#"{"species":"dog","duration_ms":4999}"#, 422),
            (r#"{"species":"fox","duration_ms":9000}"#, 422),
            (r#"{"species":"cat","duration_ms":6000,"audio":"raw"}"#, 422),
        ] {
            let req = Request::post("/v1/recordings/preflight")
                .header("content-type", "application/json")
                .body(Body::from(json))
                .unwrap();
            let res = super::app().oneshot(req).await.unwrap();
            assert_eq!(res.status(), status, "{json}");
            if status == 200 {
                let body = axum::body::to_bytes(res.into_body(), 512).await.unwrap();
                assert_eq!(&body[..], br#"{"analysis_available":false}"#);
            }
        }
    }
}
