
# 030 — To Slash or Not to Slash

## Concept

Axum treats /board and /board/ as different paths unless you register both or redirect one to the other.

## Task

Make GET /board and GET /board/ both reach the board page: register the canonical route and have the other return a permanent Redirect to it, then test both paths.

## Starter

```rust
async fn board() -> &'static str { todo!() }
// TODO: one route serves, one route redirects
```

## Hints

- Redirect::permanent exists alongside Redirect::to; check the status each sends.
- You can register two route() calls with different handler functions.
- Decide which spelling is canonical before writing the redirect target.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


