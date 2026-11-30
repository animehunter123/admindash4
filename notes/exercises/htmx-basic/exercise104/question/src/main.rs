use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Swap styles" }
            // TODO: three buttons, each hx-get="/frag", each with a
            // different hx-swap (innerHTML, outerHTML, beforeend)
            // and its own hx-target div.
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
