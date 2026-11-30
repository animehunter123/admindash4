use axum::{Router, extract::Query, routing::get};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use tower_http::services::ServeDir;

#[derive(Deserialize, Default)]
struct Sort { #[serde(default)] sort: String }

fn rows() -> Vec<(&'static str, i32)> {
    vec![("Lock", 42), ("Ada", 99), ("Grace", 70)]
}

fn table(sort: &str) -> Markup {
    let mut rows = rows();
    if sort == "score" {
        rows.sort_by_key(|(_, score)| *score);
    } else {
        rows.sort_by_key(|(name, _)| *name);
    }
    html! {
        table {
            tr {
                th { button hx-get="/table?sort=name" hx-target="#table" { "Name" } }
                th { button hx-get="/table?sort=score" hx-target="#table" { "Score" } }
            }
            @for (name, score) in &rows {
                tr { td { (name) } td { (score) } }
            }
        }
    }
}

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body { h1 { "Scores" } div id="table" { (table("name")) } } }
    }
}

async fn table_frag(Query(q): Query<Sort>) -> Markup {
    table(&q.sort)
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/table", get(table_frag))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3059").await.unwrap();
    println!("listening on http://127.0.0.1:3059");
    axum::serve(listener, app).await.unwrap();
}
