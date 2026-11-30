use axum::{Router, extract::{Path, State}, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

type Items = Arc<Mutex<Vec<String>>>;

fn list_fragment(items: &[String]) -> Markup {
    html! {
        ul {
            @for (i, item) in items.iter().enumerate() {
                li {
                    (item) " "
                    button hx-post=(format!("/delete/{}", i))
                        hx-target="#list"
                        hx-confirm="Delete this item?" { "✕" }
                }
            }
        }
    }
}

async fn home(State(items): State<Items>) -> Markup {
    let items = items.lock().unwrap();
    html! {
        (DOCTYPE)
        html {
            head { script src="/static/htmx.min.js" {} }
            body {
                h1 { "Deletable list" }
                div id="list" { (list_fragment(&items)) }
            }
        }
    }
}

async fn delete(State(items): State<Items>, Path(id): Path<usize>) -> Markup {
    let mut guard = items.lock().unwrap();
    if id < guard.len() {
        guard.remove(id);
    }
    list_fragment(&guard)
}

#[tokio::main]
async fn main() {
    let items: Items = Arc::new(Mutex::new(vec![
        "one".to_string(), "two".to_string(), "three".to_string(),
    ]));
    let app = Router::new()
        .route("/", get(home))
        .route("/delete/{id}", post(delete))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(items);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3016")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3016 — open it and delete a row");
    axum::serve(listener, app).await.unwrap();
}
