
# 027 — The Polite Bouncer at the Fallback Door

## Concept

Router::fallback registers the handler used when no route matches, replacing Axum's bare default 404.

## Task

Add a fallback that returns status 404 plus a small HTML page saying the page wandered off, and prove a known route still wins over the fallback.

## Starter

```rust
async fn not_found() -> impl IntoResponse { todo!() }
// TODO: Router::new().route("/", get(home)).fallback(not_found)
```

## Hints

- fallback is a method on Router, chained after route().
- Return a (StatusCode, Html(...)) tuple so the status is not 200.
- Test both an unknown path and / so you know matching routes take priority.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


