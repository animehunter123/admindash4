use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Modal demo" }
            button hx-get="/modal" hx-target="#modal" { "Open" }
            div id="modal" {}
        } }
    }
}

async fn modal() -> Markup {
    html! {
        div class="dialog" style="border: 1px solid #888; padding: 1rem;" {
            h2 { "Hello from the server" }
            p { "This dialog was rendered by a handler, not by JavaScript." }
            button hx-get="/empty" hx-target="#modal" { "Close" }
        }
    }
}

async fn empty() -> &'static str { "" }

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/modal", get(modal))
        .route("/empty", get(empty))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3052").await.unwrap();
    println!("listening on http://127.0.0.1:3052");
    axum::serve(listener, app).await.unwrap();
}
