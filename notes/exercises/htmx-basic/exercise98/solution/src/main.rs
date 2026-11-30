use axum::{Router, Form, extract::State, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct NewPost { text: String }

type Posts = Arc<Mutex<Vec<String>>>;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Board" }
            p { "Posts: " span id="count" { "1" } }
            ul id="posts" { li { "welcome" } }
            form hx-post="/add" hx-target="#posts" hx-swap="beforeend" {
                input name="text"; button { "Add" }
            }
        } }
    }
}

async fn add(State(posts): State<Posts>, Form(form): Form<NewPost>) -> Markup {
    let mut guard = posts.lock().unwrap();
    guard.push(form.text.clone());
    let total = guard.len();
    html! {
        li { (form.text) }
        span id="count" hx-swap-oob="true" { (total) }
    }
}

#[tokio::main]
async fn main() {
    let posts: Posts = Arc::new(Mutex::new(vec!["welcome".to_string()]));
    let app = Router::new()
        .route("/", get(home))
        .route("/add", post(add))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(posts);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3049").await.unwrap();
    println!("listening on http://127.0.0.1:3049");
    axum::serve(listener, app).await.unwrap();
}
