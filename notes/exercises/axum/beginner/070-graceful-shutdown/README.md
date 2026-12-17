
# 070 — Landing the Plane

## Concept

axum::serve(...).with_graceful_shutdown(signal) stops accepting new connections and finishes in-flight ones when the signal future resolves.

## Task

Wire graceful shutdown: serve your app with a shutdown signal future that completes on Ctrl-C via tokio::signal::ctrl_c(), and print "shutting down politely" when it fires. Start the server, curl it, press Ctrl-C, and observe the process exit cleanly instead of being cut off mid-sentence.

## Starter

```rust
async fn shutdown_signal() {
    // TODO: await tokio::signal::ctrl_c(), then print
}
// TODO: axum::serve(listener, app).with_graceful_shutdown(shutdown_signal()).await
```

## Hints

- tokio::signal::ctrl_c() returns a future that resolves on SIGINT.
- with_graceful_shutdown is a method on the serve future, chained before .await.
- The print belongs after the ctrl_c await inside the signal function, so it fires exactly at shutdown.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


