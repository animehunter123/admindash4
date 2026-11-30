use axum::{Router, routing::get};
use maud::{Markup, html};

struct App { name: &'static str, route: &'static str, enabled: bool }

async fn home() -> Markup {
    let apps = vec![
        App { name: "CopyPasta", route: "/copypasta", enabled: true },
        App { name: "RemoteShell", route: "/remoteshell", enabled: false },
        App { name: "Board", route: "/board", enabled: true },
    ];
    html! {
        h1 { "Apps" }
        ul {
            // @for is Maud's loop: it runs the block once per item.
            @for app in &apps {
                li {
                    a href=(app.route) { (app.name) }
                    // @if is Maud's conditional.
                    @if !app.enabled {
                        " (disabled)"
                    }
                }
            }
        }
        p { "Total apps: " (apps.len()) }
    }
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(home));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3011")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3011");
    axum::serve(listener, app).await.unwrap();
}
