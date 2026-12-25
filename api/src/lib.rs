pub fn app() -> axum::Router {
    axum::Router::new()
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
