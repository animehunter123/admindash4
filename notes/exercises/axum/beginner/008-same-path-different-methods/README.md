
# 008 — Same Door, Different Knock

## Concept

A route dispatches on method as well as path: get() and post() handlers can share one path via method chaining.

## Task

Build a guestbook door at /guestbook: GET returns "sign the guestbook!" and POST returns "thanks for signing!". Register both methods on the same path and test each with curl (remember curl -X POST).

## Starter

```rust
use axum::{routing::get, Router};

async fn show_form() -> &'static str { todo!() }
async fn sign() -> &'static str { todo!() }

// TODO: one path, two methods
```

## Hints

- get(a).post(b) chains method routers for a single .route() call.
- A GET handler and a POST handler are separate functions even though the path matches.
- curl sends GET by default; -X POST flips it so you can prove both work.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


