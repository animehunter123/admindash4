use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, PreEscaped, html};

async fn home() -> Markup {
    let bio = "<script>alert(1)</script> I love dashboards";
    // TODO: render bio as text (escaped) and a trusted
    // "<strong>admin</strong>" badge with PreEscaped.
    html! {
        (DOCTYPE)
        html { body { h1 { "Profile" } p { (bio) } } }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3041").await.unwrap();
    println!("listening on http://127.0.0.1:3041");
    axum::serve(listener, app).await.unwrap();
}
