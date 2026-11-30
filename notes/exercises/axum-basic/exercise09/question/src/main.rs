use axum::{Router, routing::get};

async fn hello() -> &'static str {
    // TODO: return a greeting that mentions admindash4.
    "Hello, world!"
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(hello));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3001")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3001");
    axum::serve(listener, app).await.unwrap();
}
