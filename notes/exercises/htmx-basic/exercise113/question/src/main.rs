use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use std::time::{SystemTime, UNIX_EPOCH};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Mini dashboard" }
            // TODO: three widget boxes, each with hx-get="/widget/<name>"
            // hx-trigger="every 3s" and a "loading…" placeholder.
            div { "widgets: todo" }
        } }
    }
}

async fn clock() -> Markup {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    html! { span { "clock: " (secs) } }
}

async fn counter() -> Markup {
    html! { span { "posts: 3" } }
}

async fn notes() -> Markup {
    html! { span { "notes: 2" } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/widget/clock", get(clock))
        .route("/widget/counter", get(counter))
        .route("/widget/notes", get(notes))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3064").await.unwrap();
    println!("listening on http://127.0.0.1:3064");
    axum::serve(listener, app).await.unwrap();
}
