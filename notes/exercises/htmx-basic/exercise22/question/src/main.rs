use axum::{Router, Form, extract::State, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

type Items = Arc<Mutex<Vec<String>>>;

// TODO: home shows the list + a form that posts to /add with
//   hx-post="/add" hx-target="#list" — the server returns the
//   WHOLE list fragment, so the list updates without a reload.
// TODO: POST /add reads Form<NewItem { name: String }>, pushes it,
// and returns the list fragment. Factor the fragment into a
// fn list_fragment(items: &[String]) -> Markup used by both handlers.

#[derive(Deserialize)]
struct NewItem { name: String }

#[tokio::main]
async fn main() {
    let items: Items = Arc::new(Mutex::new(vec!["proxmox".to_string()]));
    let app = Router::new()
        .route("/", get(|| async { "todo" }))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(items);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3014")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3014");
    axum::serve(listener, app).await.unwrap();
}
