
# 064 — A Nicer Dead End

## Concept

Router::fallback registers a handler for every request that matches no route, replacing the default empty 404.

## Task

Give your server a proper lost-and-found desk: a fallback handler returning 404 with a friendly HTML page saying the visitor is lost and linking home. Unmatched paths everywhere (including under nested prefixes) should land there. The default 404 from exercise 7 has officially been promoted.

## Starter

```rust
use axum::{http::StatusCode, response::Html, Router};

async fn lost() -> (StatusCode, Html<&'static str>) { todo!() }

// TODO: Router::new()...fallback(lost)
```

## Hints

- fallback takes a handler like any other; return the 404 status yourself — the fallback does not set it for you.
- Forgetting the explicit StatusCode::NOT_FOUND is the classic bug: a friendly page served with 200.
- The fallback catches all methods, so a POST to nowhere gets the page too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


