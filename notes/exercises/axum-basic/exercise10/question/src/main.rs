use axum::{Router, routing::get};

// TODO: add handlers + routes for:
//   GET /board     -> "Message Board"
//   GET /widgets   -> "Widgets"
//   GET /links     -> "Links"
// Keep the existing / route too.

async fn home() -> &'static str { "home" }

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3002")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3002");
    axum::serve(listener, app).await.unwrap();
}
