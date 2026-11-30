use axum::{Router, http::{StatusCode, Uri}, response::Html, routing::get};
use maud::{DOCTYPE, Markup, html};

fn error_page(code: u16, message: &str) -> Markup {
    html! {
        (DOCTYPE)
        html { body { h1 { (code) " — " (message) } p { a href="/" { "Back home" } } } }
    }
}

async fn home() -> Markup {
    html! { (DOCTYPE) html { body { h1 { "Home" } } } }
}

async fn boom() -> (StatusCode, Markup) {
    // TODO: return 500 with error_page(500, "something broke").
    (StatusCode::OK, html! { "todo" })
}

async fn not_found(uri: Uri) -> (StatusCode, Markup) {
    // TODO: return 404 with error_page naming the missing path.
    (StatusCode::NOT_FOUND, error_page(404, "not found"))
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/boom", get(boom))
        .fallback(not_found);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3046").await.unwrap();
    println!("listening on http://127.0.0.1:3046");
    axum::serve(listener, app).await.unwrap();
}
