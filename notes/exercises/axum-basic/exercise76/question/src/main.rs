use axum::{Router, Json, extract::Query, routing::get};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Page { #[serde(default = "one")] page: usize, #[serde(default = "ten")] per_page: usize }
fn one() -> usize { 1 }
fn ten() -> usize { 10 }

#[derive(Serialize)]
struct Item { n: usize }

async fn items(Query(page): Query<Page>) -> Json<Vec<Item>> {
    // TODO: build 25 items, clamp per_page to 1..=50, skip/take the
    // requested page, return it as JSON.
    let _ = page;
    Json(vec![])
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/items", get(items));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3027").await.unwrap();
    println!("listening on http://127.0.0.1:3027");
    axum::serve(listener, app).await.unwrap();
}
