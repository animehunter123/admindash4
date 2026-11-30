use axum::{Router, http::{StatusCode, Uri}, response::Html, routing::get};

async fn home() -> &'static str { "home" }

async fn not_found(uri: Uri) -> (StatusCode, Html<String>) {
    // TODO: return 404 and an HTML page naming uri.
    (StatusCode::NOT_FOUND, Html("<h1>not found</h1>".to_string()))
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .fallback(not_found);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3032").await.unwrap();
    println!("listening on http://127.0.0.1:3032");
    axum::serve(listener, app).await.unwrap();
}
