use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

// TODO: write a shell(title, content) function that returns a
// full HTML page: DOCTYPE, <html>, <head><title>, <body> with a
// <nav> (links to /, /board, /widgets) and the content inside <main>.
// TODO: make home() and board() both use shell().

async fn home() -> Markup {
    html! { "todo" }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3010")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3010");
    axum::serve(listener, app).await.unwrap();
}
