use axum::{Router, routing::get};
use maud::{DOCTYPE, Markup, html};

// The shell: every page shares this. `content` is itself Markup,
// so pages compose instead of duplicating the wrapper.
fn shell(title: &str, content: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html {
            head { title { (title) } }
            body {
                nav {
                    a href="/" { "Home" } " | "
                    a href="/board" { "Board" } " | "
                    a href="/widgets" { "Widgets" }
                }
                main { (content) }
                footer { "admindash4 exercise — the shell never changes" }
            }
        }
    }
}

async fn home() -> Markup {
    shell("Home", html! { h1 { "Home" } p { "The board and widgets live here." } })
}

async fn board() -> Markup {
    shell("Board", html! { h1 { "Message Board" } p { "Posts go here." } })
}

async fn widgets() -> Markup {
    shell("Widgets", html! { h1 { "Widgets" } p { "Widgets go here." } })
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/board", get(board))
        .route("/widgets", get(widgets));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3010")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3010");
    axum::serve(listener, app).await.unwrap();
}
