
# 081 — Too Much of a Good Thing

## Concept

Body extractors enforce a default request size limit (2MB in Axum) and reject oversized bodies with 413 Payload Too Large.

## Task

Build POST /api/blob taking Json<serde_json::Value> and returning the byte length of the received JSON re-serialized. Then send a small payload (works) and a generated oversized one (a JSON string of 3 million characters, built with python3 or head -c and /dev/zero-free creativity) and capture the 413. Finally, raise the limit for this route with DefaultBodyLimit and show the big payload succeed.

## Starter

```rust
async fn blob(axum::Json(v): axum::Json<serde_json::Value>) -> String { todo!() }
// TODO: .layer(axum::extract::DefaultBodyLimit::max(10 * 1024 * 1024)) on the route
```

## Hints

- DefaultBodyLimit::disable() also exists; max(n) is the more instructive choice.
- The limit layer applies per-route or per-router — scope it to the blob route only.
- serde_json::Value accepts any JSON, which keeps the focus on size rather than schema.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


