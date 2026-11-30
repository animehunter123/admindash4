use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use std::time::{SystemTime, UNIX_EPOCH};
use tower_http::services::ServeDir;

// htmx: hx-get fetches /time, hx-target says where the answer goes.
// The server returns a FRAGMENT (just a <span>), not a whole page.
async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html {
            head { script src="/static/htmx.min.js" {} }
            body {
                h1 { "htmx clock" }
                button hx-get="/time" hx-target="#clock" { "What time is it?" }
                div id="clock" { "press the button" }
            }
        }
    }
}

async fn time() -> Markup {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs()).unwrap_or(0);
    html! { span { "Seconds since 1970: " (secs) } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/time", get(time))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3013")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3013 — open it in a browser and click the button");
    axum::serve(listener, app).await.unwrap();
}
