use axum::{Router, extract::Query, routing::get};
use maud::{Markup, html};
use serde::Deserialize;

#[derive(Deserialize)]
struct Q { name: String }

// TODO: render "Hello, <name>!" for ?name=... — and prove that
// ?name=<script>alert(1)</script> does NOT run a script.
// It should already be safe with (name). Your job: verify it,
// then find the ONE way to make it unsafe (PreEscaped) and
// explain in a comment why you must never do that with user input.

async fn home(Query(q): Query<Q>) -> Markup {
    html! { "todo" }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3012")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3012");
    axum::serve(listener, app).await.unwrap();
}
