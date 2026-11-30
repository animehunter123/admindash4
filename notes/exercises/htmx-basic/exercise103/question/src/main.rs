use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Slow fragment" }
            // TODO: a #spinner div with class htmx-indicator, and a
            // button hx-get="/slow" hx-target="#result"
            // hx-indicator="#spinner".
            div id="result" { "press the button" }
        } }
    }
}

async fn slow() -> Markup {
    tokio::time::sleep(std::time::Duration::from_secs(1)).await;
    html! { span { "done!" } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/slow", get(slow))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3054").await.unwrap();
    println!("listening on http://127.0.0.1:3054");
    axum::serve(listener, app).await.unwrap();
}
