use axum::{Router, Json, routing::{get, post}};
use serde::{Deserialize, Serialize};

// TODO: define a Note struct { title: String, body: String }
// with Serialize + Deserialize.
// TODO: GET /notes returns a JSON list with one note in it.
// TODO: POST /notes accepts a JSON note and echoes it back
// with status 201. HINT: Json(note): Json<Note>, and
// (StatusCode::CREATED, Json(note)) as the return type.

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(|| async { "use /notes" }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3004")
        .await.unwrap();
    println!("listening on http://127.0.0.1:3004");
    axum::serve(listener, app).await.unwrap();
}
