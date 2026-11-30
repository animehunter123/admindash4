use axum::{Router, Json, http::HeaderMap, response::{Html, IntoResponse, Response}, routing::get};
use serde::Serialize;

#[derive(Serialize)]
struct Note { title: String, body: String }

async fn note(headers: HeaderMap) -> Response {
    let note = Note { title: "Welcome!".to_string(), body: "same data, two shapes".to_string() };
    let wants_html = headers.get("accept")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.contains("text/html"))
        .unwrap_or(false);
    if wants_html {
        Html(format!("<h1>{}</h1><p>{}</p>", note.title, note.body)).into_response()
    } else {
        Json(note).into_response()
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/note", get(note));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3035").await.unwrap();
    println!("listening on http://127.0.0.1:3035");
    axum::serve(listener, app).await.unwrap();
}
