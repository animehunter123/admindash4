use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Params { #[serde(default)] theme: String }

async fn home(Query(params): Query<Params>) -> Markup {
    let themes = ["light", "dark", "auto"];
    let current = if params.theme.is_empty() { "light".to_string() } else { params.theme };
    html! {
        (DOCTYPE)
        html { body {
            h1 { "Theme" }
            form {
                select name="theme" {
                    @for theme in &themes {
                        option value=(theme) selected[(*theme == current)] { (theme) }
                    }
                }
                button { "Apply" }
            }
        } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3045").await.unwrap();
    println!("listening on http://127.0.0.1:3045");
    axum::serve(listener, app).await.unwrap();
}
