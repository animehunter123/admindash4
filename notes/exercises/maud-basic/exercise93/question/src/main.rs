use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Params { #[serde(default)] page: String }

async fn home(Query(params): Query<Params>) -> Markup {
    let page = if params.page.is_empty() { "home".to_string() } else { params.page };
    let enabled = true;
    // TODO: nav links Home/Board/Admin; the one matching `page`
    // gets class="active". Add a badge span: class "ok" when enabled.
    html! {
        (DOCTYPE)
        html { body {
            nav { a href="/?page=home" { "Home" } " | " a href="/?page=board" { "Board" } " | " a href="/?page=admin" { "Admin" } }
            p { "page: " (page) " enabled: " (enabled) }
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
