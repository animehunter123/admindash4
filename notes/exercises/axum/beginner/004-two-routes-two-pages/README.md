
# 004 — A Tale of Two Routes

## Concept

One Router can hold many routes; each path dispatches to its own handler.

## Task

Grow your server into a tiny two-page site for a fictional lighthouse: GET / returns a welcome line and GET /light returns whether the lamp is on. Two routes, two handlers, two different texts.

## Starter

```rust
use axum::{routing::get, Router};

async fn home() -> &'static str { todo!() }
async fn light() -> &'static str { todo!() }

// TODO: one Router, two routes
```

## Hints

- Chain .route() calls on the same Router builder.
- The path strings must start with a slash.
- Handlers do not need to know about each other; the Router is the only matchmaker.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


