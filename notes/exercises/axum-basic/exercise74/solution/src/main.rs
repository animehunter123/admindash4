use axum::{Router, Json, extract::State, routing::get, http::StatusCode};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Serialize, Deserialize, Clone)]
struct Todo { text: String }

type Todos = Arc<RwLock<Vec<Todo>>>;

async fn list(State(todos): State<Todos>) -> Json<Vec<Todo>> {
    Json(todos.read().await.clone())
}

async fn add(State(todos): State<Todos>, Json(todo): Json<Todo>)
    -> (StatusCode, Json<Todo>)
{
    todos.write().await.push(todo.clone());
    (StatusCode::CREATED, Json(todo))
}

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
