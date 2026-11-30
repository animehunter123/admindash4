// MAP TO ADMINDASH4:
//   shell()            -> backend/src/layout.rs (shell/topbar/topnav)
//   Board state        -> data/admindash4.json "posts" (here: memory only)
//   /board/add         -> panels/board.rs create_post (+ require_login there)
//   /search            -> pages.rs search_index + search.ts (here: server filter)
//   widgets + /run     -> panels/widgets.rs (launch/run, login_only there)
//   htmx fragments     -> the fragment endpoints all over admin.rs/copypasta.rs
use axum::{Router, Form, extract::{Path, Query, State}, routing::{get, post}};
use maud::{DOCTYPE, Markup, html};
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tower_http::services::ServeDir;

#[derive(Clone)]
struct Post { author: String, title: String, body: String }
#[derive(Clone)]
struct Widget { id: &'static str, title: &'static str, body: &'static str }

type Board = Arc<Mutex<Vec<Post>>>;

const WIDGETS: &[Widget] = &[
    Widget { id: "clock", title: "Server time", body: "The server says: it is later than it was." },
    Widget { id: "hello", title: "Hello widget", body: "Hello from a widget!" },
];
const LINKS: &[(&str, &str)] = &[
    ("Board", "/board"), ("Widgets", "/widgets"), ("Home", "/"),
];

fn shell(current: &str, title: &str, content: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html {
            head {
                title { (title) }
                script src="/static/htmx.min.js" {}
                style { "body { font-family: sans-serif; max-width: 700px; margin: 2rem auto; } nav a.active { font-weight: bold; } .card { border: 1px solid #888; border-radius: 8px; padding: 1rem; margin: 1rem 0; }" }
            }
            body {
                nav {
                    a href="/" class=(if current == "/" { "active" } else { "" }) { "Home" } " | "
                    a href="/board" class=(if current == "/board" { "active" } else { "" }) { "Board" } " | "
                    a href="/widgets" class=(if current == "/widgets" { "active" } else { "" }) { "Widgets" }
                }
                main { (content) }
                footer { a href="/" { "mini admindash4" } " — built in exercises 25–28" }
            }
        }
    }
}

fn posts_fragment(posts: &[Post]) -> Markup {
    html! {
        @for post in posts {
            article { h3 { (post.title) } p { "by " (post.author) } p { (post.body) } }
        }
    }
}

fn search_fragment(board: &[Post], q: &str) -> Markup {
    let needle = q.to_lowercase();
    let post_hits: Vec<&Post> = board.iter()
        .filter(|p| p.title.to_lowercase().contains(&needle)
            || p.body.to_lowercase().contains(&needle))
        .collect();
    let link_hits: Vec<&(&str, &str)> = LINKS.iter()
        .filter(|(name, _)| name.to_lowercase().contains(&needle))
        .collect();
    let has_links = !link_hits.is_empty();
    let has_posts = !post_hits.is_empty();
    html! {
        @if has_links {
            h3 { "Pages" }
            ul { @for (name, route) in link_hits { li { a href=(route) { (name) } } } }
        }
        @if has_posts { h3 { "Posts" } (posts_fragment(&post_hits.iter().map(|p| (*p).clone()).collect::<Vec<_>>())) }
        @if !has_links && !has_posts { p { "no matches for '" (q) "'" } }
    }
}

async fn home(State(board): State<Board>) -> Markup {
    let _ = board;
    shell("/", "Home", html! {
        h1 { "Home" }
        input name="q" placeholder="Search…" hx-get="/search" hx-target="#results" hx-trigger="keyup changed delay:200ms" autofocus;
        div id="results" {}
        p { "The board lives at /board; the widgets at /widgets." }
    })
}

#[derive(Deserialize)]
struct Q { #[serde(default)] q: String }

async fn search(State(board): State<Board>, Query(params): Query<Q>) -> Markup {
    let posts = board.lock().unwrap();
    search_fragment(&posts, &params.q)
}

async fn board(State(board): State<Board>) -> Markup {
    let posts = board.lock().unwrap();
    shell("/board", "Board", html! {
        h1 { "Message Board" }
        div id="posts" { (posts_fragment(&posts)) }
        form hx-post="/board/add" hx-target="#posts" {
            input name="author" placeholder="author";
            input name="title" placeholder="title";
            input name="body" placeholder="message";
            button { "Post" }
        }
    })
}

#[derive(Deserialize)]
struct NewPost { author: String, title: String, body: String }

async fn add_post(State(board): State<Board>, Form(data): Form<NewPost>) -> Markup {
    let mut guard = board.lock().unwrap();
    guard.push(Post { author: data.author, title: data.title, body: data.body });
    posts_fragment(&guard)
}

async fn widgets_page() -> Markup {
    shell("/widgets", "Widgets", html! {
        h1 { "Widgets" }
        @for w in WIDGETS {
            div class="card" {
                h3 { (w.title) }
                div id=(format!("widget-{}", w.id)) { "press Run" }
                button hx-get=(format!("/widgets/{}/run", w.id)) hx-target=(format!("#widget-{}", w.id)) { "▶ Run" }
            }
        }
    })
}

async fn widget_run(Path(id): Path<String>) -> Markup {
    match WIDGETS.iter().find(|w| w.id == id) {
        Some(w) => html! { p { (w.body) } },
        None => html! { p { "no such widget" } },
    }
}

#[tokio::main]
async fn main() {
    let board_state: Board = Arc::new(Mutex::new(vec![Post {
        author: "admin".to_string(), title: "Welcome!".to_string(),
        body: "This is the message board.".to_string(),
    }]));
    let app = Router::new()
        .route("/", get(home))
        .route("/search", get(search))
        .route("/board", get(board))
        .route("/board/add", post(add_post))
        .route("/widgets", get(widgets_page))
        .route("/widgets/{id}/run", get(widget_run))
        .nest_service("/static", ServeDir::new("static"))
        .with_state(board_state);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3020")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3020 — the whole mini dashboard is live");
    axum::serve(listener, app).await.unwrap();
}
