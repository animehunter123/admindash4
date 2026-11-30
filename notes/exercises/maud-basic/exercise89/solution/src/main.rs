use axum::{Router, Form, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;

#[derive(Deserialize, Default)]
struct Prefs { name: String, colour: String }

fn form(prefs: &Prefs, message: &str) -> Markup {
    html! {
        (DOCTYPE)
        html { body {
            h1 { "Preferences" }
            p { (message) }
            form method="post" action="/save" {
                input name="name" value=(prefs.name);
                input name="colour" value=(prefs.colour);
                button { "Save" }
            }
        } }
    }
}

async fn save(Form(prefs): Form<Prefs>) -> Markup {
    let message = format!("saved: {}", prefs.name);
    form(&prefs, &message)
}

async fn home() -> Markup {
    form(&Prefs::default(), "")
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/save", post(save));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3040").await.unwrap();
    println!("listening on http://127.0.0.1:3040");
    axum::serve(listener, app).await.unwrap();
}
