
# 063 — Right Path, Wrong Verb

## Concept

When a path exists but the method does not, Axum answers 405 Method Not Allowed by default.

## Task

Register only GET /only-reading, then probe it with POST, PUT and DELETE via curl -i, recording each status. Now add a fallback specifically for wrong methods using method_not_allowed_fallback on the route so the 405 carries the friendly body "that verb is not welcome here". Same status, better manners.

## Starter

```rust
use axum::{routing::get, Router, http::StatusCode};

async fn only_reading() -> &'static str { "for your eyes only" }
async fn no_verbs() -> (StatusCode, &'static str) { todo!() }
// TODO: get(only_reading).method_not_allowed_fallback(no_verbs) — or the route-level equivalent in your Axum version
```

## Hints

- In Axum 0.8 the fallback attaches to the method router returned by get(...).
- The status should stay 405 — friendly body, honest code.
- If your version phrases the API differently, the concept to search docs for is 'method_not_allowed_fallback'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


