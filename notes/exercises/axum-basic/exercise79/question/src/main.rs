use axum::{Router, extract::Path, http::HeaderMap, response::Redirect, routing::get};

fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    // TODO: parse the "cookie" header: split on ';', then on '=',
    // return the trimmed value for `name`.
    let _ = (headers, name);
    None
}

async fn home(headers: HeaderMap) -> String {
    let name = read_cookie(&headers, "name").unwrap_or_else(|| "stranger".to_string());
    format!("hello, {}", name)
}

async fn set(Path(name): Path<String>) -> (HeaderMap, Redirect) {
    // TODO: build a HeaderMap with set-cookie: name=<name>; Path=/
    // and return it with Redirect::to("/").
    (HeaderMap::new(), Redirect::to("/"))
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(home))
        .route("/set/{name}", get(set));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3030").await.unwrap();
    println!("listening on http://127.0.0.1:3030");
    axum::serve(listener, app).await.unwrap();
}
