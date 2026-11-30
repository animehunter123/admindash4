use axum::{Router, Form, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct NewItem { text: String }

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "List" }
            div id="toast" style="position: fixed; top: 1rem; right: 1rem;" {}
            ul id="items" { li { "welcome" } }
            form hx-post="/add" hx-target="#items" hx-swap="beforeend" {
                input name="text"; button { "Add" }
            }
        } }
    }
}

async fn add(Form(form): Form<NewItem>) -> Markup {
    html! {
        li { (form.text) }
        div id="toast" hx-swap-oob="true" style="position: fixed; top: 1rem; right: 1rem;" { "Added: " (form.text) }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/add", post(add))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3058").await.unwrap();
    println!("listening on http://127.0.0.1:3058");
    axum::serve(listener, app).await.unwrap();
}
