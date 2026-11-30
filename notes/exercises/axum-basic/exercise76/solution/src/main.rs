use axum::{Router, Json, extract::Query, routing::get};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Page { #[serde(default = "one")] page: usize, #[serde(default = "ten")] per_page: usize }
fn one() -> usize { 1 }
fn ten() -> usize { 10 }

#[derive(Serialize)]
struct Item { n: usize }

async fn items(Query(page): Query<Page>) -> Json<Vec<Item>> {
    let per_page = page.per_page.clamp(1, 50);
    let page_no = page.page.max(1);
    let skip = (page_no - 1) * per_page;
    let all: Vec<Item> = (1..=25).map(|n| Item { n }).collect();
    Json(all.into_iter().skip(skip).take(per_page).collect())
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/items", get(items));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3027").await.unwrap();
    println!("listening on http://127.0.0.1:3027");
    axum::serve(listener, app).await.unwrap();
}
