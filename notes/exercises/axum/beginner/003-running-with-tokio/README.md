
# 003 — Start Your Engines

## Concept

#[tokio::main] turns main into an async runtime, TcpListener::bind reserves an address, and axum::serve(listener, app) runs the server forever.

## Task

Take the router from the previous exercise and actually run it: bind a Tokio TCP listener on 127.0.0.1:3000 and serve your app. Visit it with curl or a browser and confirm your greeting comes back — your server is officially alive and taking requests it will probably regret.

## Starter

```rust
// Cargo.toml needs: axum = "0.8", tokio = { version = "1", features = ["full"] }
#[tokio::main]
async fn main() {
    // TODO: build the app, bind 127.0.0.1:3000, serve it
}
```

## Hints

- bind() and serve() are both async and both return Results — expect() with a friendly message is fine here.
- The listener is created first and moved into axum::serve along with the app.
- If the port is taken, the bind fails loudly; that error message is your friend, not a bug in your code.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


