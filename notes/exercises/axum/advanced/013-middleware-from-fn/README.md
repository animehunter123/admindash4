
# Axum 013 - Middleware with from_fn

> Track: Axum · Exercise 13 of 25 · Hints only - no solutions.

## Concept

middleware::from_fn turns an async function (Request, Next) -> Response into middleware - ideal for app-specific checks like login gating (admindash4 gates the board in this spirit: check, then either run or reject).

## Task

Write middleware that rejects requests without an x-token: demo header with 401, using from_fn at router level for a protected sub-router, leaving a health route open. Merge the two routers.

## Starter snippet

```rust
use axum::{middleware::{self, Next}, http::Request, response::Response};
// TODO: auth fn + wiring
```

## Hints

- Call next.run(req).await to continue the chain; return early to block.
- Header lookup: req.headers().get("x-token").

## Check yourself

No header -> 401 on protected routes, header -> 200, health always 200.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


