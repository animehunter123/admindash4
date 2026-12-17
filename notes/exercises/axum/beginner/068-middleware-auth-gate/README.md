
# 068 — The Velvet Rope

## Concept

Middleware can short-circuit: inspect a header and return an error response without ever calling next.

## Task

Write gate middleware that checks for an x-password header equal to "swordfish": correct requests pass through to a GET /club handler; wrong or missing ones get 401 "members only" and the handler never runs. Prove the short-circuit by making the club handler print to the console — silence means the rope held.

## Starter

```rust
use axum::{extract::Request, http::StatusCode, middleware::Next, response::{IntoResponse, Response}};

async fn gate(req: Request, next: Next) -> Response {
    // TODO: check req.headers() BEFORE deciding on next.run
    todo!()
}
```

## Hints

- Returning early with (StatusCode::UNAUTHORIZED, "members only").into_response() skips the handler entirely.
- Apply the layer only to the club route's router (merge a gated sub-router) so the rest of the site stays public.
- Header comparison: get the value, to_str it, compare with ==.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


