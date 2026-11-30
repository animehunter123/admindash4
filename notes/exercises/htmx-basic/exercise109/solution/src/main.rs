use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize, Default)]
struct Page { #[serde(default = "one")] n: usize }
fn one() -> usize { 1 }

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body { h1 { "Items" } div id="page" hx-get="/page?n=1" hx-trigger="load" { "loading…" } } }
    }
}

async fn page(Query(p): Query<Page>) -> Markup {
    let per_page: usize = 5;
    let total: usize = 12;
    let pages = total.div_ceil(per_page);
    let n = p.n.clamp(1, pages);
    let start = (n - 1) * per_page + 1;
    let end = (start + per_page - 1).min(total);
    let prev = format!("/page?n={}", n - 1);
    let next = format!("/page?n={}", n + 1);
    html! {
        @for i in start..=end { p { "item " (i) } }
        p { "Page " (n) " of " (pages) }
        @if n > 1 { button hx-get=(prev) hx-target="#page" { "Prev" } }
        @if n < pages { button hx-get=(next) hx-target="#page" { "Next" } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/page", get(page))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3060").await.unwrap();
    println!("listening on http://127.0.0.1:3060");
    axum::serve(listener, app).await.unwrap();
}
