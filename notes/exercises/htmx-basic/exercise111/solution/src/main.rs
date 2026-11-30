use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize, Default)]
struct Search { #[serde(default)] q: String }

fn items() -> Vec<&'static str> {
    vec!["rust book", "axum guide", "maud templates", "htmx handbook", "tokio tour"]
}

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Search" }
            input name="q" placeholder="type to search…"
                hx-get="/search" hx-trigger="keyup changed delay:300ms" hx-target="#results";
            ul id="results" {}
        } }
    }
}

async fn search(Query(s): Query<Search>) -> Markup {
    let q = s.q.to_lowercase();
    html! {
        @for item in items().iter().filter(|i| q.is_empty() || i.contains(q.as_str())) {
            li { (item) }
        }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/search", get(search))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3062").await.unwrap();
    println!("listening on http://127.0.0.1:3062");
    axum::serve(listener, app).await.unwrap();
}
