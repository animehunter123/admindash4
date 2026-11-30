use axum::{Router, Form, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct NameForm { #[serde(default)] username: String }

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Pick a name" }
            form {
                input name="username" hx-post="/check" hx-trigger="change" hx-target="#username-error";
                span id="username-error" {}
            }
        } }
    }
}

async fn check(Form(form): Form<NameForm>) -> String {
    if form.username.chars().count() >= 3 {
        String::new()
    } else {
        "name must be at least 3 letters".to_string()
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/check", post(check))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3053").await.unwrap();
    println!("listening on http://127.0.0.1:3053");
    axum::serve(listener, app).await.unwrap();
}
