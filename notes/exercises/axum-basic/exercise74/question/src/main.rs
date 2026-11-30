use axum::{Router, Json, extract::State, routing::get};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Serialize, Deserialize, Clone)]
struct Todo { text: String }

type Todos = Arc<RwLock<Vec<Todo>>>;

// TODO: GET /todos returns the list as JSON.
// TODO: POST /todos appends the posted Todo and returns it with 201.

#[tokio::main]
async fn main() {
    let todos: Todos = Arc::new(RwLock::new(vec![
        Todo { text: "learn axum".to_string() },
    ]));
    let app = Router::new()
        .route("/todos", get(list).post(add))
        .with_state(todos);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3025").await.unwrap();
    println!("listening on http://127.0.0.1:3025");
    axum::serve(listener, app).await.unwrap();
}

async fn list(State(todos): State<Todos>) -> Json<Vec<Todo>> {
    // TODO: return the list as JSON.
    Json(vec![])
}

async fn add(State(todos): State<Todos>, Json(todo): Json<Todo>) -> Json<Todo> {
    // TODO: push the todo into the store, then return it.
    Json(todo)
}
