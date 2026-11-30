use axum::{Router, Json, extract::{Path, State}, http::StatusCode, routing::{get, post}};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

#[derive(Serialize, Deserialize, Clone)]
struct Note { title: String, body: String }

type Notes = Arc<Mutex<Vec<Note>>>;

async fn list(State(notes): State<Notes>) -> Json<Vec<Note>> {
    Json(notes.lock().unwrap().clone())
}

async fn create(State(notes): State<Notes>, Json(note): Json<Note>) -> (StatusCode, Json<Note>) {
    notes.lock().unwrap().push(note.clone());
    (StatusCode::CREATED, Json(note))
}

// TODO: PUT /notes/{id} replaces the note at id (404 when missing).
// TODO: DELETE /notes/{id} removes it and answers "deleted" (404 when missing).

#[tokio::main]
async fn main() {
    let notes: Notes = Arc::new(Mutex::new(vec![
        Note { title: "Welcome!".to_string(), body: "first note".to_string() },
    ]));
    let app = Router::new()
        .route("/notes", get(list).post(create))
        .route("/notes/{id}", axum::routing::put(update).delete(remove))
        .with_state(notes);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3033").await.unwrap();
    println!("listening on http://127.0.0.1:3033");
    axum::serve(listener, app).await.unwrap();
}

async fn update(State(notes): State<Notes>, Path(id): Path<usize>, Json(note): Json<Note>)
    -> Result<Json<Note>, (StatusCode, String)>
{
    // TODO: replace the note at id, or 404 when it is missing.
    let _ = (notes, id, note);
    Err((StatusCode::NOT_FOUND, "todo".to_string()))
}

async fn remove(State(notes): State<Notes>, Path(id): Path<usize>)
    -> Result<String, (StatusCode, String)>
{
    // TODO: remove the note at id and answer "deleted", or 404.
    let _ = (notes, id);
    Err((StatusCode::NOT_FOUND, "todo".to_string()))
}
