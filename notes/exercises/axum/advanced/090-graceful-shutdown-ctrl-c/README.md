
# 090 — Shutting Down Like a Gentleman

## Concept

axum::serve(...).with_graceful_shutdown(signal) stops accepting new connections on a signal and lets in-flight requests finish.

## Task

Wire a main() that serves with graceful shutdown driven by tokio::signal::ctrl_c, factor the signal future into its own async fn, and add a comment tracing what happens to an in-flight request when Ctrl+C lands.

## Starter

```rust
async fn shutdown_signal() {
    tokio::signal::ctrl_c().await.expect("ctrl_c handler");
}
// TODO: axum::serve(listener, app()).with_graceful_shutdown(shutdown_signal())
```

## Hints

- with_graceful_shutdown takes a future, not a closure returning bool.
- app() must be a MakeService-compatible value — Router works directly.
- You cannot easily oneshot-test real signals; a manual run is the verification here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


