
# 015 — The Strong Silent Type

## Concept

A handler can return a bare StatusCode, producing a response with that status and an empty body.

## Task

Add DELETE-style housekeeping to a toy server: a handler for GET /gone that returns only StatusCode::GONE, and one for GET /nope that returns only StatusCode::UNAUTHORIZED. No bodies allowed — these responses communicate purely by vibe and number.

## Starter

```rust
use axum::http::StatusCode;

async fn gone() -> StatusCode {
    // TODO: return the status, nothing else
}
```

## Hints

- StatusCode itself implements IntoResponse.
- curl -i will show an empty body with content-length: 0 — that is success, not a bug.
- 410 Gone differs from 404: it means 'was here, deliberately removed'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


