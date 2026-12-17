
# 011 — Say It With a Status Code

## Concept

Returning (StatusCode, body) as a tuple lets a handler choose the HTTP status alongside the response body.

## Task

Build a teapot-adjacent status playground: GET /created returns 201 with "made a thing", GET /teapot returns 418 with "short and stout", and GET / returns 200. One handler per route, each returning a tuple.

## Starter

```rust
use axum::http::StatusCode;

async fn created() -> (StatusCode, &'static str) {
    // TODO: 201 + body
}
```

## Hints

- StatusCode lives in axum::http (re-exported from the http crate).
- Named constants like StatusCode::CREATED beat raw numbers for readability.
- The tuple implements IntoResponse, so no extra wrapping is needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


