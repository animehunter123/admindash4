use axum::{Router, Form, response::Html, routing::{get, post}};
use serde::Deserialize;

// The form page: plain HTML in a string. Html(...) sets the
// content type to text/html so the browser renders it.
async fn form_page() -> Html<&'static str> {
    Html(r#"<h1>Say hello</h1>
<form method="post" action="/greet">
  <input name="name" placeholder="your name">
  <button>Submit</button>
</form>"#)
}

#[derive(Deserialize)]
struct Greet {
    name: String,
}

// Form<T> parses application/x-www-form-urlencoded bodies —
// exactly what a plain <form> sends. A missing field is a 400.
async fn greet(Form(data): Form<Greet>) -> String {
    format!("Hello, {}!", data.name)
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(form_page))
        .route("/greet", post(greet));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3006")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3006 — open it in a browser");
    axum::serve(listener, app).await.unwrap();
}
