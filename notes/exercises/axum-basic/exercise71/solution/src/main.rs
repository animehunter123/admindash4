use axum::{Router, routing::get, http::HeaderMap};

async fn hello(headers: HeaderMap) -> String {
    match headers.get("user-agent").and_then(|v| v.to_str().ok()) {
        Some(agent) => format!("you are: {}", agent),
        None => "no user-agent".to_string(),
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(hello));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3022").await.unwrap();
    println!("listening on http://127.0.0.1:3022");
    axum::serve(listener, app).await.unwrap();
}
