use axum::{Router, response::Html, routing::get};
use maud::{Markup, html};

// TODO: make home() return a real page with Maud:
//   <h1>admindash4</h1> and a <p> with a welcome message.
// HINT: html! { h1 { "admindash4" } p { "welcome" } }

async fn home() -> Markup {
    html! { "todo" }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3009")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3009");
    axum::serve(listener, app).await.unwrap();
}
