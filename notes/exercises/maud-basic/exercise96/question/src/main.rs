use axum::{Router, Json, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Serialize;

#[derive(Serialize, Clone)]
struct Note { title: String, body: String }

fn the_note() -> Note {
    Note { title: "Welcome!".to_string(), body: "one struct, two shapes".to_string() }
}

async fn note_html() -> Markup {
    // TODO: render the_note() as HTML: <h1> title, <p> body.
    html! { (DOCTYPE) html { body { h1 { "todo" } } } }
}

async fn note_json() -> Json<Note> {
    Json(the_note())
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/note", get(note_html))
        .route("/api/note", get(note_json));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3047").await.unwrap();
    println!("listening on http://127.0.0.1:3047");
    axum::serve(listener, app).await.unwrap();
}
