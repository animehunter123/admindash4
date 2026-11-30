use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Params { #[serde(default)] q: String }

struct Bookmark { title: &'static str, url: &'static str, tags: &'static [&'static str] }

fn all() -> Vec<Bookmark> {
    vec![
        Bookmark { title: "Rust Book", url: "https://doc.rust-lang.org/book/", tags: &["rust", "docs"] },
        Bookmark { title: "Axum docs", url: "https://docs.rs/axum/", tags: &["rust", "web"] },
        Bookmark { title: "MDN", url: "https://developer.mozilla.org/", tags: &["web", "docs"] },
    ]
}

async fn home(Query(params): Query<Params>) -> Markup {
    let q = params.q.to_lowercase();
    // TODO: filter all() by q (title, url, or tags, case-insensitive;
    // empty q shows everything), render each as a card with a link
    // and tag chips, and keep q in the search box value.
    let _ = q;
    html! { (DOCTYPE) html { body { h1 { "Bookmarks" } p { "todo" } } } }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3048").await.unwrap();
    println!("listening on http://127.0.0.1:3048");
    axum::serve(listener, app).await.unwrap();
}
