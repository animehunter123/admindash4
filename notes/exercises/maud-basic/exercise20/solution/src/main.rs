use axum::{Router, extract::Query, routing::get};
use maud::{Markup, html};
use serde::Deserialize;

#[derive(Deserialize)]
struct Q { name: String }

async fn home(Query(q): Query<Q>) -> Markup {
    html! {
        h1 { "Hello, " (q.name) "!" }
        p { "Try ?name=<script>alert(1)</script> — view the page source: the tags are escaped to &lt;script&gt; and cannot run." }
        // NEVER do this with user input:
        // (maud::PreEscaped(q.name)) — PreEscaped inserts raw HTML
        // with no escaping. It exists for YOUR OWN trusted markup
        // (e.g. a widget's stored HTML), never for a stranger's text.
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3012")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3012 — try ?name=<script>alert(1)</script>");
    axum::serve(listener, app).await.unwrap();
}
