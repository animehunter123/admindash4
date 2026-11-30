use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

fn card(title: &str, body: &str) -> Markup {
    html! {
        div class="card" {
            h2 { (title) }
            p { (body) }
        }
    }
}

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { body {
            h1 { "Widgets" }
            (card("clock", "shows the time"))
            (card("board", "shows the posts"))
        } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3038").await.unwrap();
    println!("listening on http://127.0.0.1:3038");
    axum::serve(listener, app).await.unwrap();
}
