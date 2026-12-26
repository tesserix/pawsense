//! Reserve before any billable upstream call. Never hold a DB connection during inference.
use crate::pets::{Accounts, Owner};
use axum::http::StatusCode;

pub(crate) enum Operation {
    Observation,
    Chat,
    Places,
}

impl Operation {
    fn name(&self) -> &'static str {
        match self {
            Self::Observation => "observation",
            Self::Chat => "chat",
            Self::Places => "places",
        }
    }
}

pub(crate) async fn reserve(
    owner: &Owner,
    state: &Accounts,
    operation: Operation,
) -> Result<(), StatusCode> {
    let busy = StatusCode::SERVICE_UNAVAILABLE;
    let mut tx = owner.transaction(&state.pool).await?;
    let kind = operation.name();
    let owner_query = match operation {
        Operation::Observation => sqlx::query_scalar("SELECT reserve_observation()"),
        Operation::Chat | Operation::Places => {
            sqlx::query_scalar("SELECT reserve_care($1)").bind(kind)
        }
    };
    let allowed: bool = owner_query.fetch_one(&mut *tx).await.map_err(|_| busy)?;
    if !allowed {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    let available: bool = sqlx::query_scalar("SELECT public.reserve_shared_budget($1)")
        .bind(kind)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| busy)?;
    if !available {
        // Dropping the transaction also restores the owner's hourly allowance.
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    tx.commit().await.map_err(|_| busy)
}
