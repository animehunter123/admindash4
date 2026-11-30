use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

async fn home() -> Markup {
    let items = vec![("clock", 10), ("board", 12), ("kanban", 8)];
    // TODO: render a <table> with one row per item and a final
    // "Total" row. Compute the total with iter().map().sum().
    html! {
        (DOCTYPE)
        html { body { h1 { "Prices" } p { "todo: the table" } } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3042").await.unwrap();
    println!("listening on http://127.0.0.1:3042");
    axum::serve(listener, app).await.unwrap();
}
