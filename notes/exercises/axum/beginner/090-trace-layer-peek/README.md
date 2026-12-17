
# 090 — Professional Narration

## Concept

tower-http's TraceLayer adds production-style request/response logging middleware maintained by the ecosystem, enabled with one layer.

## Task

Replace your hand-rolled logging (exercise 65) with TraceLayer::new_for_http() on the same app, initialize tracing_subscriber so the logs actually appear, and compare the output. Note in a comment one thing the library version gives you that yours did not (request ids? latencies? span context?) — the ecosystem's bouncer keeps a better notebook.

## Starter

```rust
// Cargo.toml: tower-http features = ["trace"], tracing-subscriber = "0.3"
use tower_http::trace::TraceLayer;

// TODO: tracing_subscriber::fmt::init(); then .layer(TraceLayer::new_for_http())
```

## Hints

- Without tracing_subscriber::fmt::init() the layer emits events into the void — silent success is the trap.
- TraceLayer logs on request and response with levels you can tune later.
- Keep your old middleware in a comment or branch; comparing is the exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


