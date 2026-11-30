use axum::{Router, routing::get};

async fn home() -> &'static str {
    "open /static/hello.txt — it is served from disk, not from a handler"
}

#[tokio::main]
async fn main() {
    // TODO: nest ServeDir::new("static") at "/static".
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3024").await.unwrap();
    println!("listening on http://127.0.0.1:3024");
    axum::serve(listener, app).await.unwrap();
}
