use axum::{Router, routing::get, middleware::{self, Next}, http::Request, response::Response};
use axum::body::Body;

async fn hello() -> &'static str { "hello from exercise 70" }

// TODO: write `log(req: Request<Body>, next: Next) -> Response`:
// print "{} {}", req.method(), req.uri(), then return next.run(req).await.
async fn log(req: Request<Body>, next: Next) -> Response {
    next.run(req).await
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/", get(hello))
        .layer(middleware::from_fn(log));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3021").await.unwrap();
    println!("listening on http://127.0.0.1:3021");
    axum::serve(listener, app).await.unwrap();
}
