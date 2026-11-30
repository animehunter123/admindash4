use axum::{Router, Json, routing::post, http::StatusCode};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Note { title: String, body: String }

#[derive(Serialize)]
struct ErrorBody { error: String }

async fn create(Json(note): Json<Note>) -> Result<(StatusCode, Json<Note>), (StatusCode, Json<ErrorBody>)> {
    // TODO: if note.title.trim() is empty, return Err 422 with
    // ErrorBody { error: "title is required" }. Otherwise Ok 201.
    Ok((StatusCode::CREATED, Json(note)))
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/notes", post(create));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3026").await.unwrap();
    println!("listening on http://127.0.0.1:3026");
    axum::serve(listener, app).await.unwrap();
}
