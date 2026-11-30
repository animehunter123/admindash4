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
    // TODO: sort a copy of rows() by name or by score, render the
    // table with hx-get headers for /table?sort=name and ?sort=score.
    let _ = sort;
    html! { table { tr { td { "todo" } } } }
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
