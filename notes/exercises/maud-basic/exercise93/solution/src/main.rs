use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Params { #[serde(default)] page: String }

async fn home(Query(params): Query<Params>) -> Markup {
    let page = if params.page.is_empty() { "home".to_string() } else { params.page };
    let enabled = true;
    let home_class = if page == "home" { "active" } else { "" };
    let board_class = if page == "board" { "active" } else { "" };
    let admin_class = if page == "admin" { "active" } else { "" };
    let badge_class = if enabled { "ok" } else { "off" };
    let badge_text = if enabled { "on" } else { "off" };
    html! {
        (DOCTYPE)
        html { body {
            nav {
                a href="/?page=home" class=(home_class) { "Home" }
                " | "
                a href="/?page=board" class=(board_class) { "Board" }
                " | "
                a href="/?page=admin" class=(admin_class) { "Admin" }
            }
            p {
                "status: "
                span class=(badge_class) { (badge_text) }
            }
        } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3044").await.unwrap();
    println!("listening on http://127.0.0.1:3044");
    axum::serve(listener, app).await.unwrap();
}
