use axum::{Router, routing::get};
use maud::{Markup, html};

// Maud: HTML as Rust code. html! { ... } builds a Markup value.
// Text in quotes is ESCAPED automatically — user input can never
// break out of the page with a <script> tag.
async fn home() -> Markup {
    let title = "admindash4";
    html! {
        h1 { (title) }
        p { "Welcome to the dashboard. This page is Rust code, not a template file." }
        ul {
            li { "Board" }
            li { "Widgets" }
            li { "Links" }
        }
    }
}

#[tokio::main]
async fn main() {
    // Markup implements IntoResponse (maud's "axum" feature),
    // so a handler can return it directly.
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3009")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3009 — curl it and view the HTML");
    axum::serve(listener, app).await.unwrap();
}
