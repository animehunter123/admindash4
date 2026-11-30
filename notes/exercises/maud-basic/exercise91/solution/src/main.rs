use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

async fn home() -> Markup {
    let items = vec![("clock", 10), ("board", 12), ("kanban", 8)];
    let total: i32 = items.iter().map(|(_, price)| price).sum();
    html! {
        (DOCTYPE)
        html { body {
            h1 { "Prices" }
            table {
                tr { th { "Item" } th { "Price" } }
                @for (name, price) in &items {
                    tr { td { (name) } td { (price) } }
                }
                tr { td { "Total" } td { (total) } }
            }
        } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3042").await.unwrap();
    println!("listening on http://127.0.0.1:3042");
    axum::serve(listener, app).await.unwrap();
}
