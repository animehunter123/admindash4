use axum::{Router, http::{StatusCode, Uri}, response::Html, routing::get};

async fn home() -> &'static str { "home" }

async fn not_found(uri: Uri) -> (StatusCode, Html<String>) {
    let body = format!("<h1>404 — not found</h1><p>There is no page at <code>{}</code>.</p><p><a href=\"/\">Back home</a></p>", uri);
    (StatusCode::NOT_FOUND, Html(body))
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
