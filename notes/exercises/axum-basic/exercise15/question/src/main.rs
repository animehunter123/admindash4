use axum::{Router, extract::Path, http::StatusCode, response::IntoResponse, routing::get};

// TODO: GET /notes/{id} looks up a note by id in a tiny list.
// If it exists, return it (200). If not, return 404 with the
// body "no note with that id". HINT: return a
// Result<String, (StatusCode, String)> — Axum turns Err into
// the error response. (StatusCode, String) implements IntoResponse.

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(|| async { "use /notes/{id}" }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3007")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3007");
    axum::serve(listener, app).await.unwrap();
}
