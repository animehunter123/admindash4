use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

fn layout(title: &str, body: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html { head { title { (title) } } body { h1 { (title) } (body) } }
    }
}

fn admin_layout(title: &str, body: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html { head { title { (title) } } body {
            div class="banner" style="background: red; color: white;" { "ADMIN" }
            h1 { (title) }
            (body)
        } }
    }
}

async fn home() -> Markup {
    layout("Home", html! { p { "public page" } })
}

async fn admin() -> Markup {
    admin_layout("Admin", html! { p { "admin page" } })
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
