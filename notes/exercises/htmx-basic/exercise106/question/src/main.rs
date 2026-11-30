use axum::{Router, extract::Path, routing::get};
use maud::{DOCTYPE, Markup, html};
use tower_http::services::ServeDir;

fn tabs(active: &str) -> Markup {
    let board_class = if active == "board" { "active" } else { "" };
    let widgets_class = if active == "widgets" { "active" } else { "" };
    let settings_class = if active == "settings" { "active" } else { "" };
    html! {
        button hx-get="/tab/board" hx-target="#panel" class=(board_class) { "Board" }
        button hx-get="/tab/widgets" hx-target="#panel" class=(widgets_class) { "Widgets" }
        button hx-get="/tab/settings" hx-target="#panel" class=(settings_class) { "Settings" }
    }
}

async fn home() -> Markup {
    html! {
        (DOCTYPE)
        html { head { script src="/static/htmx.min.js" {} }
        body { h1 { "Tabs" } nav id="tabs" { (tabs("board")) } div id="panel" { "board panel" } } }
    }
}

async fn tab(Path(name): Path<String>) -> Markup {
    // TODO: return the panel text for `name` PLUS an out-of-band
    // <nav id="tabs" hx-swap-oob="true"> with the new active tab.
    html! { p { (name) " panel" } }
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/tab/{name}", get(tab))
        .nest_service("/static", ServeDir::new("static"));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3057").await.unwrap();
    println!("listening on http://127.0.0.1:3057");
    axum::serve(listener, app).await.unwrap();
}
