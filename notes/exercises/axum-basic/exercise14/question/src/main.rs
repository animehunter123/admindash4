use axum::{Router, Form, routing::{get, post}};
use serde::Deserialize;

// TODO: GET / shows a <form> with one text input named "name"
// and a submit button, posting to /greet.
// TODO: POST /greet reads the form and answers "Hello, <name>!".
// HINT: Form(data): Form<Greet> where
// #[derive(Deserialize)] struct Greet { name: String }
// HINT: a handler can return a String of HTML; the browser
// renders it. Set no content type — the browser sniffs it.

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(|| async { "todo" }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3006")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3006");
    axum::serve(listener, app).await.unwrap();
}
