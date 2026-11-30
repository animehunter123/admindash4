use axum::{Router, Json, http::StatusCode, routing::get};
use serde::{Deserialize, Serialize};

// Serialize = struct -> JSON. Deserialize = JSON -> struct.
// serde_derive writes both implementations for you.
#[derive(Serialize, Deserialize, Clone)]
struct Note {
    title: String,
    body: String,
}

async fn list_notes() -> Json<Vec<Note>> {
    Json(vec![Note {
        title: "Welcome!".to_string(),
        body: "This is the message board.".to_string(),
    }])
}

// Json<Note> as an argument parses the request body; a bad body
// is rejected before the handler runs.
async fn create_note(Json(note): Json<Note>) -> (StatusCode, Json<Note>) {
    (StatusCode::CREATED, Json(note))
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(|| async { "use /notes" }))
        .route("/notes", get(list_notes).post(create_note));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3004")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3004");
    axum::serve(listener, app).await.unwrap();
}
