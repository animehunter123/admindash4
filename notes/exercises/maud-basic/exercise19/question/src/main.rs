use axum::{Router, routing::get};
use maud::{Markup, html};

struct App { name: &'static str, route: &'static str, enabled: bool }

// TODO: render the apps as a <ul>. Each <li> shows the name and
// route. Disabled apps (enabled == false) should show "(disabled)".
// HINT: @for app in apps { ... } and @if app.enabled { ... }

async fn home() -> Markup {
    let apps = vec![
        App { name: "CopyPasta", route: "/copypasta", enabled: true },
        App { name: "RemoteShell", route: "/remoteshell", enabled: false },
        App { name: "Board", route: "/board", enabled: true },
    ];
    html! { "todo" }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3011")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3011");
    axum::serve(listener, app).await.unwrap();
}
