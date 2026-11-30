use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct Page { #[serde(default = "one")] page: usize }
fn one() -> usize { 1 }

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Items" }
            div id="list" hx-get="/items?page=1" hx-trigger="load" { "loading…" }
        } }
    }
}

async fn items(Query(p): Query<Page>) -> Markup {
    let per_page = 5;
    let total = 12;
    let start = (p.page - 1) * per_page + 1;
    let end = (start + per_page - 1).min(total);
    let next = format!("/items?page={}", p.page + 1);
    html! {
        @for n in start..=end {
            p { "item " (n) }
        }
        @if end < total {
            div hx-get=(next) hx-trigger="revealed" hx-swap="outerHTML" { "loading more…" }
        }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/items", get(items))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3051").await.unwrap();
    println!("listening on http://127.0.0.1:3051");
    axum::serve(listener, app).await.unwrap();
}
