
# 002 — Hello, Router

## Concept

Router::new().route(path, get(handler)) maps a URL path and HTTP method to an async handler function.

## Task

Build an app with one route: GET / answers with the text "hello from my first handler". The handler must be a separate async function, not a closure, so you can see how Axum treats plain functions as handlers.

## Starter

```rust
use axum::{routing::get, Router};

async fn hello() -> &'static str {
    // TODO: return your greeting
}

// TODO: build the Router with one route
```

## Hints

- A handler is just an async fn whose return value implements IntoResponse — a &str already does.
- route() takes the path as a string and get(handler) as the method router.
- You are not serving it yet; constructing the Router value is the whole exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


