
# 009 — The Trailing Slash Trap

## Concept

Axum matches paths exactly: /about and /about/ are different paths unless you register both.

## Task

Register GET /about for a page about a very serious potato museum, then visit /about/ and watch it 404. Fix the site so both spellings show the page, and note in a comment which approach you chose and one downside of it.

## Starter

```rust
use axum::{routing::get, Router};

async fn about() -> &'static str { "The Potato Museum: est. 2024" }

// TODO: make /about and /about/ both work
```

## Hints

- The simplest fix is registering the same handler twice under two paths.
- A handler can be reused in many routes because handlers are just functions.
- Later tools (redirects) offer another answer; for now, exact matching is the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


