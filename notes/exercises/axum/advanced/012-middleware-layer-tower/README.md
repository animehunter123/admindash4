
# Axum 012 - Middleware with tower Layers

> Track: Axum · Exercise 12 of 25 · Hints only - no solutions.

## Concept

Layers wrap the whole router: tracing, compression, CORS, timeouts. tower_http provides common ones. Order matters - outer layers run first.

## Task

Add TraceLayer from tower_http to a small router, and a layer adding a header to every response. Verify the header appears even on a 404.

## Starter snippet

```rust
// Cargo: tower-http with trace / set-header features (check feature names in docs)
// TODO: router.layer(...)
```

## Hints

- Apply .layer() to the Router after routes are defined.
- If a feature name is wrong, cargo's error lists close matches - read it.

## Check yourself

Every response, including 404, carries the added header; logs show traces.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


