
# 065 — The Polite Bouncer's Notebook

## Concept

middleware::from_fn wraps every request with a function that can inspect it, call next.run(request), and inspect the response.

## Task

Write logging middleware that prints "--> <METHOD> <PATH>" before passing the request on and "<-- <STATUS>" after the response returns, then layer it over a small two-route app. Visit both routes plus a 404 and watch the server console narrate its own life.

## Starter

```rust
use axum::{extract::Request, middleware::{self, Next}, response::Response};

async fn log(req: Request, next: Next) -> Response {
    // TODO: print before, run next, print status, return response
    todo!()
}
// TODO: .layer(middleware::from_fn(log))
```

## Hints

- next.run(req).await is the moment the real handler executes — your code brackets it.
- The request's method and uri are readable before you hand it over; after run() you only have the response.
- Middleware applies to the router it is layered on — layer at the top level to see everything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


