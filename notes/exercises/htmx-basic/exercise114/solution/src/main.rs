use axum::{Router, Form, extract::State, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct NewPost { text: String }

type Posts = Arc<Mutex<Vec<String>>>;

async fn home(State(posts): State<Posts>) -> Markup {
    let posts = posts.lock().unwrap().clone();
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Mini dashboard" }
            nav { a href="/" { "Home" } " | " a href="/board" { "Board" } }
            div id="toast" style="position: fixed; top: 1rem; right: 1rem;" {}
            p { "Posts: " span id="count" { (posts.len()) } }
            div hx-get="/widget/clock" hx-trigger="every 3s" { "clock: loading…" }
            ul id="posts" {
                @for post in &posts { li { (post) } }
            }
            form hx-post="/add" hx-target="#posts" hx-swap="beforeend" {
                input name="text"; button { "Add" }
            }
        } }
    }
}

async fn clock() -> Markup {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    html! { span { "clock: " (secs) } }
}

async fn add(State(posts): State<Posts>, Form(form): Form<NewPost>) -> Markup {
    let mut guard = posts.lock().unwrap();
    guard.push(form.text.clone());
    let total = guard.len();
    html! {
        li { (form.text) }
        span id="count" hx-swap-oob="true" { (total) }
        div id="toast" hx-swap-oob="true" style="position: fixed; top: 1rem; right: 1rem;" { "Added: " (form.text) }
    }
}

#[tokio::main]
async fn main() {
    let posts: Posts = Arc::new(Mutex::new(vec!["welcome".to_string()]));
    let app = Router::new()
        .route("/", get(home))
        .route("/add", post(add))
        .route("/widget/clock", get(clock))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(posts);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3065").await.unwrap();
    println!("listening on http://127.0.0.1:3065");
    axum::serve(listener, app).await.unwrap();
}
