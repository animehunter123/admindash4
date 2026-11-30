use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

const APPS: &[&str] = &["copypasta", "remoteshell", "board", "widgets", "kanban", "links", "buttonboard"];

fn results_fragment(q: &str) -> Markup {
    let needle = q.to_lowercase();
    let hits: Vec<&&str> = APPS.iter()
        .filter(|name| name.to_lowercase().contains(&needle))
        .collect();
    html! {
        ul {
            @for name in &hits {
                li { (name) }
            }
            @if hits.is_empty() {
                li { "no matches" }
            }
        }
    }
}

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html {
            head { script src="/static/htmx.min.js" {} }
            body {
                h1 { "Search the apps" }
                input name="q" placeholder="type to filter…"
                    hx-get="/search" hx-target="#results"
                    hx-trigger="keyup changed delay:200ms";
                div id="results" { (results_fragment("")) }
            }
        }
    }
}

#[derive(Deserialize)]
struct Q { #[serde(default)] q: String }

async fn search(Query(params): Query<Q>) -> Markup {
    results_fragment(&params.q)
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/search", get(search))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3015")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3015 — open it and type");
    axum::serve(listener, app).await.unwrap();
}
