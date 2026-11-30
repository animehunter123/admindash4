use axum::{Router, Form, extract::{Path, State}, routing::post};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;
use axum::routing::get;

type Items = Arc<Mutex<Vec<String>>>;

// TODO: each list row gets a delete button:
//   <button hx-post="/delete/0" hx-target="#list"
//           hx-confirm="Delete this item?">✕</button>
// TODO: POST /delete/{id} removes that index and returns the
// list fragment (reuse the pattern from exercise 22).

#[tokio::main]
async fn main() {
    let items: Items = Arc::new(Mutex::new(vec!["one".to_string(), "two".to_string(), "three".to_string()]));
    let app = Router::new()
        .route("/", get(|| async { "todo" }))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(items);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3016")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3016");
    axum::serve(listener, app).await.unwrap();
}
