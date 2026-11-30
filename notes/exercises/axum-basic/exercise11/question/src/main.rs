use axum::{Router, extract::{Path, Query}, routing::get};
use serde::Deserialize;

// TODO: GET /hello/{name} should greet that name:
//   curl http://127.0.0.1:3003/hello/Lock  ->  "Hello, Lock!"
// TODO: GET /search?q=proxmox should answer:
//   "searching for: proxmox"
// HINT: #[derive(Deserialize)] struct Search { q: String }

async fn home() -> &'static str { "use /hello/{name} and /search?q=..." }

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3003")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3003");
    axum::serve(listener, app).await.unwrap();
}
