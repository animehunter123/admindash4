use axum::{Router, Json, extract::{Path, State}, http::StatusCode, routing::{get, post, put, delete}};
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

async fn update(State(notes): State<Notes>, Path(id): Path<usize>, Json(note): Json<Note>)
    -> Result<Json<Note>, (StatusCode, String)>
{
    let mut guard = notes.lock().unwrap();
    match guard.get_mut(id) {
        Some(slot) => { *slot = note.clone(); Ok(Json(note)) }
        None => Err((StatusCode::NOT_FOUND, format!("no note {}", id))),
    }
}

async fn remove(State(notes): State<Notes>, Path(id): Path<usize>)
    -> Result<String, (StatusCode, String)>
{
    let mut guard = notes.lock().unwrap();
    if id < guard.len() {
        guard.remove(id);
        Ok("deleted".to_string())
    } else {
        Err((StatusCode::NOT_FOUND, format!("no note {}", id)))
    }
}

#[tokio::main]
async fn main() {
    let notes: Notes = Arc::new(Mutex::new(vec![
        Note { title: "Welcome!".to_string(), body: "first note".to_string() },
    ]));
    let app = Router::new()
        .route("/notes", get(list).post(create))
        .route("/notes/{id}", put(update).delete(remove))
        .with_state(notes);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3033").await.unwrap();
    println!("listening on http://127.0.0.1:3033");
    axum::serve(listener, app).await.unwrap();
}
