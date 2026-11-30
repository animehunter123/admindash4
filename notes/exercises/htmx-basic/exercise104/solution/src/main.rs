use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Swap styles" }
            button hx-get="/frag" hx-target="#a" hx-swap="innerHTML" { "innerHTML" }
            button hx-get="/frag" hx-target="#b" hx-swap="outerHTML" { "outerHTML" }
            button hx-get="/frag" hx-target="#c" hx-swap="beforeend" { "beforeend" }
            div id="a" { "A: waiting" }
            div id="b" { "B: waiting" }
            div id="c" { "C: waiting" }
        } }
    }
}

async fn frag() -> Markup {
    html! { p { "fresh" } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/frag", get(frag))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3055").await.unwrap();
    println!("listening on http://127.0.0.1:3055");
    axum::serve(listener, app).await.unwrap();
}
