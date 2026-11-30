use axum::{Router, routing::get, http::{HeaderMap, StatusCode}};

async fn create() -> (StatusCode, HeaderMap, String) {
    let mut headers = HeaderMap::new();
    headers.insert("x-panel", "board".parse().unwrap());
    (StatusCode::CREATED, headers, "created".to_string())
}

async fn old() -> StatusCode {
    StatusCode::GONE
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(create))
        .route("/old", get(old));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3023").await.unwrap();
    println!("listening on http://127.0.0.1:3023");
    axum::serve(listener, app).await.unwrap();
}
