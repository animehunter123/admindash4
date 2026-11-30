use axum::{Router, Form, routing::post};
use serde::Deserialize;

#[derive(Deserialize)]
struct Prefs {
    name: String,
    #[serde(default)]
    newsletter: Option<String>,
    #[serde(default)]
    theme: Option<String>,
}

async fn prefs(Form(p): Form<Prefs>) -> String {
    let newsletter = if p.newsletter.is_some() { "yes" } else { "no" };
    let theme = p.theme.unwrap_or_else(|| "default".to_string());
    format!("{}, newsletter: {}, theme: {}", p.name, newsletter, theme)
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/prefs", post(prefs));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3029").await.unwrap();
    println!("listening on http://127.0.0.1:3029");
    axum::serve(listener, app).await.unwrap();
}
