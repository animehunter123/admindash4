use axum::{Router, routing::get, http::HeaderMap};

async fn hello(headers: HeaderMap) -> String {
    // TODO: read the "user-agent" header; answer "you are: <value>"
    // or "no user-agent" when it is missing.
    "hello".to_string()
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(hello));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3022").await.unwrap();
    println!("listening on http://127.0.0.1:3022");
    axum::serve(listener, app).await.unwrap();
}
