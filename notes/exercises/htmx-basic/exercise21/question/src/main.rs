use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

// TODO: the home page has a button:
//   <button hx-get="/time" hx-target="#clock">What time is it?</button>
//   <div id="clock">press the button</div>
// TODO: GET /time returns a fragment: the current time as a <span>.
// HINT: std::time::SystemTime + format!("{:?}", ...). Keep it simple:
// return the number of seconds since the Unix epoch.
// HINT: serve htmx.min.js from ./static with ServeDir, or copy the
// script tag below. The static/ folder already contains htmx.min.js.

async fn home() -> Markup {
    html! { "todo" }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3013")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3013");
    axum::serve(listener, app).await.unwrap();
}
