use pawsense::pets::{Accounts, routes};
use sqlx::postgres::PgPoolOptions;
use std::{env::var, time::Duration};
use tokio::{net::TcpListener, signal};
use tower_http::timeout::TimeoutLayer;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let accounts = Accounts {
        pool: PgPoolOptions::new()
            .max_connections(5)
            .acquire_timeout(Duration::from_secs(3))
            .connect(&var("DATABASE_URL")?)
            .await?,
        issuer: var("COGNITO_ISSUER")?,
        client: var("COGNITO_CLIENT_ID")?,
        keys: serde_json::from_str::<jsonwebtoken::jwk::JwkSet>(&var("COGNITO_JWKS")?)?.into(),
    };
    let api = pawsense::app()
        .merge(routes(accounts))
        .layer(TimeoutLayer::with_status_code(
            axum::http::StatusCode::REQUEST_TIMEOUT,
            Duration::from_secs(26),
        ));
    let listener = TcpListener::bind("0.0.0.0:8080").await?;
    let mut term = signal::unix::signal(signal::unix::SignalKind::terminate())?;
    axum::serve(listener, api)
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = signal::ctrl_c() => {},
                _ = term.recv() => {},
            }
        })
        .await?;
    Ok(())
}
