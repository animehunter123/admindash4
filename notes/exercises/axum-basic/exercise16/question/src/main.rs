use axum::{Router, Json, extract::{Path, State}, http::StatusCode, routing::{get, post}};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

// TODO: finish this tiny notes API (state: Arc<Mutex<Vec<Note>>>):
//   GET  /notes       -> all notes as JSON
//   POST /notes       -> add a note (JSON body), return 201 + the note
//   GET  /notes/{id}   -> one note, or 404
//   POST /notes/{id}/delete -> remove it, return 200 "deleted" or 404
// Notes need an id: use the Vec index as the id (0, 1, 2...).
// HINT: reuse the patterns from exercises 12, 13 and 15.

#[derive(Serialize, Deserialize, Clone)]
struct Note { title: String, body: String }

type Notes = Arc<Mutex<Vec<Note>>>;

#[tokio::main]
async fn main() {
    let notes: Notes = Arc::new(Mutex::new(vec![]));
    let app = Router::new()
        .route("/", get(|| async { "notes API — see README" }))
        .with_state(notes);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3008")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3008");
    axum::serve(listener, app).await.unwrap();
}
