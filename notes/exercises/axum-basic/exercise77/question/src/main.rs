use axum::{Router, extract::Path, routing::get};

async fn user(Path(id): Path<u32>) -> String {
    format!("user {}", id)
}

async fn post(Path((id, pid)): Path<(u32, u32)>) -> String {
    // TODO: return "user <id>, post <pid>".
    "todo".to_string()
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/users/{id}", get(user))
        .route("/users/{id}/posts/{pid}", get(post));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3028").await.unwrap();
    println!("listening on http://127.0.0.1:3028");
    axum::serve(listener, app).await.unwrap();
}
