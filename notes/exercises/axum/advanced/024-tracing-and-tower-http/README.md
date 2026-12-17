
# Axum 024 - Tracing, CORS & ServiceBuilder

> Track: Axum · Exercise 24 of 25 · Hints only - no solutions.

## Concept

Combine production layers: TraceLayer for logs, CorsLayer for a dev frontend, and a timeout. ServiceBuilder orders layers explicitly when stacking several.

## Task

Wire TraceLayer + a permissive-for-dev CorsLayer + a timeout layer (check tower_http's current TimeoutLayer name/signature in docs) onto a merged router from earlier exercises. Initialize tracing_subscriber in main so logs actually appear, and comment which CORS setting must tighten before production.

## Starter snippet

```rust
// TODO: subscriber init + layers
```

## Hints

- Without a subscriber, tracing layers emit into the void.
- Layer order matters - verify with a header test if unsure.

## Check yourself

Requests log, CORS headers appear, timeout is configured.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


