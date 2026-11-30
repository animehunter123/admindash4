use axum::{Router, Form, extract::State, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct NewPost { text: String }

type Posts = Arc<Mutex<Vec<String>>>;

fn board(posts: &[String]) -> Markup {
    // TODO: render the posts as <li>s in a <ul id="board">.
    let _ = posts;
    html! { ul id="board" {} }
}

async fn home(State(posts): State<Posts>) -> Markup {
    let posts = posts.lock().unwrap().clone();
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Board" }
            (board(&posts))
            form hx-post="/add" hx-target="#board" hx-swap="outerHTML" {
                input name="text"; button { "Add" }
            }
        } }
    }
}

async fn board_frag(State(posts): State<Posts>) -> Markup {
    board(&posts.lock().unwrap().clone())
}

async fn add(State(posts): State<Posts>, Form(form): Form<NewPost>) -> Markup {
    // TODO: push form.text, then return board(&guard).
    let guard = posts.lock().unwrap();
    board(&guard)
}

#[tokio::main]
async fn main() {
    let posts: Posts = Arc::new(Mutex::new(vec!["welcome".to_string()]));
    let app = Router::new()
        .route("/", get(home))
        .route("/board", get(board_frag))
        .route("/add", post(add))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(posts);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3063").await.unwrap();
    println!("listening on http://127.0.0.1:3063");
    axum::serve(listener, app).await.unwrap();
}
