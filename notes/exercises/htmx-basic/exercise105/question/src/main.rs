use axum::{Router, Form, extract::{Path, State}, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

#[derive(Deserialize)]
struct EditForm { text: String }

type Rows = Arc<Mutex<Vec<String>>>;

fn row_html(id: usize, text: &str) -> Markup {
    let edit = format!("/edit/{}", id);
    html! {
        div hx-get=(edit) hx-trigger="click" hx-swap="outerHTML" { (text) " (click to edit)" }
    }
}

async fn home(State(rows): State<Rows>) -> Markup {
    let rows = rows.lock().unwrap().clone();
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body {
            h1 { "Click a row" }
            div id="rows" {
                @for (i, row) in rows.iter().enumerate() { (row_html(i, row)) }
            }
        } }
    }
}

// TODO: GET /edit/{id} returns a form (hx-post to /edit/{id},
// hx-swap outerHTML) with the current text in the input.
// TODO: POST /edit/{id} saves the text and returns row_html(id, text).

#[tokio::main]
async fn main() {
    let rows: Rows = Arc::new(Mutex::new(vec!["first row".to_string(), "second row".to_string()]));
    let app = Router::new()
        .route("/", get(home))
        .route("/edit/{id}", get(edit_form).post(save_edit))
        .with_state(rows)
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3056").await.unwrap();
    println!("listening on http://127.0.0.1:3056");
    axum::serve(listener, app).await.unwrap();
}

async fn edit_form(State(rows): State<Rows>, Path(id): Path<usize>) -> Markup {
    // TODO: return a form (hx-post to /edit/{id}, hx-swap outerHTML)
    // with the current text in the input.
    let _ = (rows, id);
    html! { form { "todo: the edit form" } }
}

async fn save_edit(State(rows): State<Rows>, Path(id): Path<usize>, Form(form): Form<EditForm>) -> Markup {
    // TODO: save the text into rows[id] and return row_html(id, text).
    let _ = (rows, id);
    row_html(id, &form.text)
}
