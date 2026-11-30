use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

fn note_list(notes: &[&str]) -> Markup {
    html! {
        ul {
            @for note in notes {
                li { (note) }
            }
        }
    }
}

async fn home() -> Markup {
    let notes = ["welcome", "second note"];
    html! {
        (DOCTYPE)
        html { body { h1 { "Notes" } (note_list(&notes)) } }
    }
}

async fn notes() -> Markup {
    let notes = ["welcome", "second note"];
    note_list(&notes)
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/notes", get(notes));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3043").await.unwrap();
    println!("listening on http://127.0.0.1:3043");
    axum::serve(listener, app).await.unwrap();
}
