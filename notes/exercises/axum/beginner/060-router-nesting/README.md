
# 060 — A Mall Inside the Mall

## Concept

Router::nest(prefix, sub_router) mounts a whole router under a path prefix; inner routes are written relative to it.

## Task

Build an API sub-router with GET /status and GET /version written as bare paths, then nest it at /api so they answer at /api/status and /api/version. The outer router also serves GET / for the humans. Write the inner routes as if the prefix does not exist — because inside that router, it doesn't.

## Starter

```rust
use axum::{routing::get, Router};

fn api() -> Router {
    // TODO: routes for /status and /version
    todo!()
}
// TODO: outer router: / plus nest("/api", api())
```

## Hints

- nest's first argument is the prefix; it must not end with a slash.
- Handlers inside the nested router cannot tell they are nested — Uri still shows the full path.
- Nesting is how real apps keep /api tidy while it grows teeth.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


