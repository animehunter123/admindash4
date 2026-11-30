use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

// The shell from exercise 18, grown up: it takes the current
// path so the nav can highlight the active page.
fn shell(current: &str, title: &str, content: Markup) -> Markup {
    let link = |path: &str, label: &str| {
        let active = current == path;
        html! {
            a href=(path) class=(if active { "active" } else { "" }) { (label) }
        }
    };
    html! {
        (DOCTYPE)
        html {
            head {
                title { (title) }
                style { "nav a.active { font-weight: bold; } body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; }" }
            }
            body {
                nav { (link("/", "Home")) " | " (link("/board", "Board")) " | " (link("/widgets", "Widgets")) }
                main { (content) }
                footer { "mini admindash4 — v0.1" }
            }
        }
    }
}

async fn home() -> Markup {
    shell("/", "Home", html! { h1 { "Home" } p { "The board and widgets live below — in the next exercises." } })
}
async fn board() -> Markup {
    shell("/board", "Board", html! { h1 { "Message Board" } p { "coming in exercise 26" } })
}
async fn widgets() -> Markup {
    shell("/widgets", "Widgets", html! { h1 { "Widgets" } p { "coming in exercise 28" } })
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/board", get(board))
        .route("/widgets", get(widgets))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3017")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3017");
    axum::serve(listener, app).await.unwrap();
}
