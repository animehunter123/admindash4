use axum::{Router, routing::get};
use tower_http::services::ServeDir;

async fn home() -> &'static str {
    "open /static/hello.txt — it is served from disk, not from a handler"
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3024").await.unwrap();
    println!("listening on http://127.0.0.1:3024");
    axum::serve(listener, app).await.unwrap();
}
