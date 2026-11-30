use axum::{Router, Json, http::HeaderMap, response::{Html, IntoResponse, Response}, routing::get};
use serde::Serialize;

#[derive(Serialize)]
struct Note { title: String, body: String }

async fn note(headers: HeaderMap) -> Response {
    let note = Note { title: "Welcome!".to_string(), body: "same data, two shapes".to_string() };
    // TODO: if the accept header contains "text/html", return HTML
    // "<h1>Welcome!</h1><p>same data, two shapes</p>"; otherwise Json(note).
    Json(note).into_response()
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/note", get(note));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3035").await.unwrap();
    println!("listening on http://127.0.0.1:3035");
    axum::serve(listener, app).await.unwrap();
}
