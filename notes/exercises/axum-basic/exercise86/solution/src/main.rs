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

async fn show(State(posts): State<Posts>, Path(id): Path<usize>) -> Result<Html<String>, (StatusCode, String)> {
    match posts.lock().unwrap().get(id) {
        Some(post) => Ok(Html(format!("<h1>{}</h1><p>{}</p><p><a href=\"/\">Back</a></p>", post.title, post.body))),
        None => Err((StatusCode::NOT_FOUND, format!("no post {}", id))),
    }
}

async fn add(State(posts): State<Posts>, Form(post): Form<Post>) -> Redirect {
    posts.lock().unwrap().push(post);
    Redirect::to("/")
}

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
