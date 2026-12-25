use tokio::{net::TcpListener, signal};

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let listener = TcpListener::bind("0.0.0.0:8080").await?;
    let mut term = signal::unix::signal(signal::unix::SignalKind::terminate())?;
    axum::serve(listener, pawsense::app())
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = signal::ctrl_c() => {},
                _ = term.recv() => {},
            }
        })
        .await
}
