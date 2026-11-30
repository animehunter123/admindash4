use axum::{Router, routing::get};

// A handler: an async fn whose return type Axum can turn into
// an HTTP response. &'static str becomes a 200 text/plain body.
async fn hello() -> &'static str {
    "Hello from admindash4's little cousin!"
}

// #[tokio::main] starts the Tokio async runtime, then runs main.
#[tokio::main]
async fn main() {
    // Router::new() + .route(path, handler) is the whole routing
    // table. get(hello) means "GET requests run hello()".
    let app = Router::new().route("/", get(hello));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3001")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3001 — try curl http://127.0.0.1:3001/");
    axum::serve(listener, app).await.unwrap();
}
