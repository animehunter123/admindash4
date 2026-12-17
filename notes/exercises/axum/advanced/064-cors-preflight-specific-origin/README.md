
# 064 — Asking Permission Cross-Origin

## Concept

CorsLayer answers OPTIONS preflight requests and stamps allow-origin headers; permissive and single-origin configs behave very differently.

## Task

Configure CorsLayer for exactly one origin (http://localhost:5173) allowing GET and POST, and test that a normal GET response carries that allow-origin while a different origin does not get it.

## Starter

```rust
use tower_http::cors::CorsLayer;
// TODO: CorsLayer::new().allow_origin([...]).allow_methods([...])
```

## Hints

- allow_origin takes HeaderValue or a parsed origin, not a bare &str in recent versions.
- A preflight is an OPTIONS request with Origin and Access-Control-Request-Method headers.
- CorsLayer::permissive() exists — write a comment on why you did not use it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


