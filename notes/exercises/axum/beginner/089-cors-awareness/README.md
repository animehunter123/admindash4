
# 089 — Permission to Phone Home

## Concept

Browsers block cross-origin fetch calls unless the server sends CORS headers; tower-http's CorsLayer adds them.

## Task

Add tower-http's CorsLayer::permissive() to a small JSON API and fetch it from a static HTML page served on a DIFFERENT port (a second tiny server or a file:// page) using JavaScript fetch. Watch it fail without the layer (browser console tells the story) and succeed with it. Add tower-http with the cors feature to Cargo.toml.

## Starter

```rust
// Cargo.toml: tower-http = { version = "0.6", features = ["cors"] }
use tower_http::cors::CorsLayer;

// TODO: app.layer(CorsLayer::permissive())
```

## Hints

- Permissive is for learning; production CORS should name specific origins — write that in a comment.
- The failure lives in the BROWSER, not the server: curl works either way, which is the confusing part worth experiencing.
- Two servers on two ports are two origins — that is all it takes to reproduce.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


