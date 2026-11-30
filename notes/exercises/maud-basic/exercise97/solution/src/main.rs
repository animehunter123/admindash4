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
    let shown: Vec<Bookmark> = all().into_iter().filter(|b| {
        q.is_empty()
            || b.title.to_lowercase().contains(&q)
            || b.url.to_lowercase().contains(&q)
            || b.tags.iter().any(|t| t.contains(q.as_str()))
    }).collect();
    html! {
        (DOCTYPE)
        html { body {
            h1 { "Bookmarks" }
            form { input name="q" value=(params.q) placeholder="search…"; button { "Search" } }
            @for b in &shown {
                div class="card" {
                    a href=(b.url) { (b.title) }
                    " "
                    @for tag in b.tags {
                        span class="tag" { "#" (tag) " " }
                    }
                }
            }
        } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3048").await.unwrap();
    println!("listening on http://127.0.0.1:3048");
    axum::serve(listener, app).await.unwrap();
}
