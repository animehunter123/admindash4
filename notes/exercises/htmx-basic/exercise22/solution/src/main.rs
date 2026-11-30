use axum::{Router, Form, extract::State, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

type Items = Arc<Mutex<Vec<String>>>;

// One function renders the list, used by the page AND by the
// fragment endpoint — the two can never drift apart.
fn list_fragment(items: &[String]) -> Markup {
    html! {
        ul {
            @for item in items {
                li { (item) }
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
                h1 { "Shopping list" }
                div id="list" { (list_fragment(&items)) }
                form hx-post="/add" hx-target="#list" {
                    input name="name" placeholder="new item";
                    button { "Add" }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct NewItem { name: String }

async fn add(State(items): State<Items>, Form(data): Form<NewItem>) -> Markup {
    let mut guard = items.lock().unwrap();
    guard.push(data.name);
    list_fragment(&guard)
}

#[tokio::main]
async fn main() {
    let items: Items = Arc::new(Mutex::new(vec!["proxmox".to_string()]));
    let app = Router::new()
        .route("/", get(home))
        .route("/add", post(add))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(items);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3014")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3014 — open it and add an item");
    axum::serve(listener, app).await.unwrap();
}
