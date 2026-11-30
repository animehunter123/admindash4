use axum::{Router, extract::Path, routing::get};

async fn greet(Path(name): Path<String>) -> String {
    format!("hello, {}", name)
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/hello/{name}", get(greet));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3034").await.unwrap();
    println!("listening on http://127.0.0.1:3034");
    axum::serve(listener, app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn greets_by_name() {
        assert_eq!(greet(Path("Lock".into())).await, "hello, Lock");
    }
}
