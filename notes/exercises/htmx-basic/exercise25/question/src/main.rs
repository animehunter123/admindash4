use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

// TODO: build the mini-dashboard shell (see exercise 18):
// nav with Home / Board / Widgets, <main> for the content,
// footer with the version. Three pages (/, /board, /widgets),
// all using shell(). The board + widgets pages can say
// "coming in the next exercises" for now.

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(|| async { "todo" }))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3017")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3017");
    axum::serve(listener, app).await.unwrap();
}
