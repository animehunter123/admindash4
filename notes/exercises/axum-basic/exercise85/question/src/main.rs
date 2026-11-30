use axum::{Router, routing::get};
use std::time::Duration;
use tower_http::timeout::TimeoutLayer;

async fn fast() -> &'static str { "fast" }

async fn slow() -> &'static str {
    tokio::time::sleep(Duration::from_secs(5)).await;
    "slow"
}

#[tokio::main]
async fn main() {
    // TODO: add .layer(TimeoutLayer::new(Duration::from_secs(2)))
    // so /slow fails after ~2s instead of 5.
    let app = Router::new()
        .route("/fast", get(fast))
        .route("/slow", get(slow));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3036").await.unwrap();
    println!("listening on http://127.0.0.1:3036");
    axum::serve(listener, app).await.unwrap();
}
