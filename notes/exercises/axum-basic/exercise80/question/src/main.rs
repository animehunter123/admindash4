use axum::{Router, response::Redirect, routing::{get, post}};

async fn new_home() -> &'static str { "welcome home" }

async fn go() -> Redirect {
    // TODO: redirect to "/" (POST-redirect-GET) instead of /new-home.
    Redirect::to("/new-home")
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/new-home", get(new_home))
        .route("/old-home", get(|| async { Redirect::to("/new-home") }))
        .route("/go", post(go));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3031").await.unwrap();
    println!("listening on http://127.0.0.1:3031");
    axum::serve(listener, app).await.unwrap();
}
