use axum::{Router, routing::get, http::{HeaderMap, StatusCode}};

async fn create() -> (StatusCode, HeaderMap, String) {
    // TODO: return 201, header "x-panel: board", body "created".
    (StatusCode::OK, HeaderMap::new(), "todo".to_string())
}

async fn old() -> StatusCode {
    // TODO: return 410 Gone.
    StatusCode::OK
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
