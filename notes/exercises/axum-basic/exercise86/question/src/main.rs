use axum::{Router, Form, extract::{Path, State}, http::StatusCode, response::{Html, Redirect}, routing::get};
use serde::Deserialize;
use std::sync::{Arc, Mutex};

#[derive(Clone, Deserialize)]
struct Post { title: String, body: String }

type Posts = Arc<Mutex<Vec<Post>>>;

async fn list(State(posts): State<Posts>) -> Html<String> {
    let posts = posts.lock().unwrap();
    let mut body = String::from("<h1>Blog</h1><ul>");
    for (i, post) in posts.iter().enumerate() {
        body.push_str(&format!("<li><a href=\"/posts/{}\">{}</a></li>", i, post.title));
    }
    body.push_str("</ul><form method=\"post\" action=\"/posts\"><input name=\"title\" placeholder=\"title\"><input name=\"body\" placeholder=\"body\"><button>Add</button></form>");
    Html(body)
}

// TODO: show(State, Path(id)) -> Result<Html<String>, (StatusCode, String)>:
// the post, or 404 "no post <id>".
// TODO: add(State, Form<Post>) -> Redirect: push the post, redirect to "/".

#[tokio::main]
async fn main() {
    let posts: Posts = Arc::new(Mutex::new(vec![
        Post { title: "Hello, blog".to_string(), body: "first post".to_string() },
    ]));
    let app = Router::new()
        .route("/", get(list))
        .route("/posts", axum::routing::post(add))
        .route("/posts/{id}", get(show))
        .with_state(posts);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3037").await.unwrap();
    println!("listening on http://127.0.0.1:3037");
    axum::serve(listener, app).await.unwrap();
}

async fn show(State(posts): State<Posts>, Path(id): Path<usize>) -> Result<Html<String>, (StatusCode, String)> {
    // TODO: show the post, or 404 "no post <id>".
    let _ = (posts, id);
    Err((StatusCode::NOT_FOUND, "todo".to_string()))
}

async fn add(State(posts): State<Posts>, Form(post): Form<Post>) -> Redirect {
    // TODO: push the post, then redirect to "/".
    let _ = (posts, post);
    Redirect::to("/")
}
