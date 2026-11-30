use axum::{Router, extract::State, routing::get};
use std::sync::{Arc, Mutex};

// TODO: keep a visit counter in shared state.
// GET / visits the counter (starting at 0), adds 1, and returns
// "visits: N". The count must survive across requests — so the
// state has to live OUTSIDE the handler, shared with Arc<Mutex<>>.
// HINT: State(counter): State<Arc<Mutex<u64>>>; lock it, add 1.

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(|| async { "todo" }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3005")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3005");
    axum::serve(listener, app).await.unwrap();
}
