use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

const APPS: &[&str] = &["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

// TODO: home has a search input:
//   <input name="q" hx-get="/search" hx-target="#results" hx-trigger="keyup changed delay:200ms">
// TODO: GET /search?q=... returns the matching app names as a <ul>
// fragment (case-insensitive substring match; empty q shows all).

#[derive(Deserialize)]
struct Q { #[serde(default)] q: String }

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(|| async { "todo" }))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3015")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3015");
    axum::serve(listener, app).await.unwrap();
}
