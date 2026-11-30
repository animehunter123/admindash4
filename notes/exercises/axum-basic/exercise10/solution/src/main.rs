use axum::{Router, routing::get};

async fn home() -> &'static str { "admindash4 home" }
async fn board() -> &'static str { "Message Board" }
async fn widgets() -> &'static str { "Widgets" }
async fn links() -> &'static str { "Links" }

#[tokio::main]
async fn main() {
    // One .route() per page. The router matches the path exactly;
    // an unknown path gets Axum's default 404.
    let app = Router::new()
        .route("/", get(home))
        .route("/board", get(board))
        .route("/widgets", get(widgets))
        .route("/links", get(links));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3002")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3002");
    axum::serve(listener, app).await.unwrap();
}
