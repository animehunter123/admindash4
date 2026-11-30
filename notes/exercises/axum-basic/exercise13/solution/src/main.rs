use axum::{Router, extract::State, routing::get};
use std::sync::{Arc, Mutex};

// Arc = shared ownership across threads (atomic reference count).
// Mutex = only one thread touches the value at a time.
// Together: many handlers, one counter, no data race.
async fn visit(State(counter): State<Arc<Mutex<u64>>>) -> String {
    let mut n = counter.lock().unwrap();
    *n += 1;
    format!("visits: {}", *n)
}

#[tokio::main]
async fn main() {
    let counter = Arc::new(Mutex::new(0u64));
    // .with_state hands the SAME Arc to every handler call.
    let app = Router::new()
        .route("/", get(visit))
        .with_state(counter);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3005")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3005 — curl it twice, watch the number grow");
    axum::serve(listener, app).await.unwrap();
}
