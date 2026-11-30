use axum::{Router, extract::{Path, Query}, routing::get};
use serde::Deserialize;

// Path<String> pulls the {name} segment out of the URL. If the
// segment is missing the route does not match at all.
async fn hello(Path(name): Path<String>) -> String {
    format!("Hello, {}!", name)
}

// Query<T> parses ?key=value pairs into a struct. A missing or
// mistyped field is a 400/422 from Axum — the handler never runs.
#[derive(Deserialize)]
struct Search {
    q: String,
}

async fn search(Query(params): Query<Search>) -> String {
    format!("searching for: {}", params.q)
}

async fn home() -> &'static str { "use /hello/{name} and /search?q=..." }

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/hello/{name}", get(hello))
        .route("/search", get(search));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3003")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3003");
    axum::serve(listener, app).await.unwrap();
}
