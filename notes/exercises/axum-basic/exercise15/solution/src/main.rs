use axum::{Router, extract::Path, http::StatusCode, routing::get};

// A handler may return Result<Ok, Err> where BOTH sides are
// responses. Err becomes the error response — no panics, no 500
// by accident.
async fn get_note(Path(id): Path<String>)
    -> Result<String, (StatusCode, String)>
{
    let notes = ["welcome", "todo", "shopping"];
    if notes.contains(&id.as_str()) {
        Ok(format!("note: {}", id))
    } else {
        Err((StatusCode::NOT_FOUND,
             format!("no note with id '{}'", id)))
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(|| async { "use /notes/{id}" }))
        .route("/notes/{id}", get(get_note));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3007")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3007");
    axum::serve(listener, app).await.unwrap();
}
