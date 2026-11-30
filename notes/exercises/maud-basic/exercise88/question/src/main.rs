use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

// TODO: write layout(title, body) and admin_layout(title, body).
// layout: <title>{title}</title> + <h1>{title}</h1> + body.
// admin_layout: the same, plus a <div class="banner">ADMIN</div>.

async fn home() -> Markup {
    html! { (DOCTYPE) html { body { h1 { "home" } } } }
}

async fn admin() -> Markup {
    html! { (DOCTYPE) html { body { h1 { "admin" } } } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/admin", get(admin));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3039").await.unwrap();
    println!("listening on http://127.0.0.1:3039");
    axum::serve(listener, app).await.unwrap();
}
