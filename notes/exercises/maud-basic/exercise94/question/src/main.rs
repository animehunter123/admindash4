use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Params { #[serde(default)] theme: String }

async fn home(Query(params): Query<Params>) -> Markup {
    let themes = ["light", "dark", "auto"];
    let current = if params.theme.is_empty() { "light".to_string() } else { params.theme };
    // TODO: render <select name="theme"> with one <option> per theme,
    // marking the current one selected.
    html! {
        (DOCTYPE)
        html { body { h1 { "Theme" } p { "current: " (current) } } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3045").await.unwrap();
    println!("listening on http://127.0.0.1:3045");
    axum::serve(listener, app).await.unwrap();
}
