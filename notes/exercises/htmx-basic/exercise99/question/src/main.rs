use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use std::time::{SystemTime, UNIX_EPOCH};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Clock" }
            // TODO: a div#clock with hx-get="/time" and
            // hx-trigger="every 2s" that shows the time.
            div id="clock" { "loading…" }
        } }
    }
}

async fn time() -> Markup {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    html! { span { "Seconds since 1970: " (secs) } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/time", get(time))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3050").await.unwrap();
    println!("listening on http://127.0.0.1:3050");
    axum::serve(listener, app).await.unwrap();
}
