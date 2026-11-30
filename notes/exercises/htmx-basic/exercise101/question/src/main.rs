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
    // TODO: return a dialog div with a title, some text, and a close
    // button that hx-gets /empty into #modal.
    html! { div { "todo: the dialog" } }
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
