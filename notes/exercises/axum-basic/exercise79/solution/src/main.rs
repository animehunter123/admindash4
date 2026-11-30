use axum::{Router, extract::Path, http::HeaderMap, response::Redirect, routing::get};

fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get("cookie")?.to_str().ok()?;
    for pair in raw.split(';') {
        let mut parts = pair.trim().splitn(2, '=');
        if parts.next() == Some(name) {
            return parts.next().map(|v| v.to_string());
        }
    }
    None
}

async fn home(headers: HeaderMap) -> String {
    let name = read_cookie(&headers, "name").unwrap_or_else(|| "stranger".to_string());
    format!("hello, {}", name)
}

async fn set(Path(name): Path<String>) -> (HeaderMap, Redirect) {
    let mut headers = HeaderMap::new();
    headers.insert("set-cookie", format!("name={}; Path=/", name).parse().unwrap());
    (headers, Redirect::to("/"))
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
