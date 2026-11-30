use axum::{Router, extract::Path, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Dashboard" }
            div hx-get="/widget/clock" hx-trigger="revealed" { "clock: loading…" }
            div hx-get="/widget/weather" hx-trigger="revealed" { "weather: loading…" }
            div hx-get="/widget/notes" hx-trigger="revealed" { "notes: loading…" }
        } }
    }
}

async fn widget(Path(name): Path<String>) -> Markup {
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    html! { p { (name) " widget loaded" } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/widget/{name}", get(widget))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3061").await.unwrap();
    println!("listening on http://127.0.0.1:3061");
    axum::serve(listener, app).await.unwrap();
}
