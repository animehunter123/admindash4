
# 033 — A Layer That Only Guards One Wing

## Concept

Calling layer() on a sub-router before nesting scopes that middleware to just that branch of the app.

## Task

Put a header-check middleware layer only on an /admin sub-router, nest it beside a public router, and test that /admin rejects headerless requests while /public ignores the header entirely.

## Starter

```rust
fn admin_routes() -> Router {
    Router::new().route("/", get(admin_home))
    // TODO: .layer(...) here, before nest
}
```

## Hints

- Order matters: layer the sub-router first, then nest the layered result.
- Reuse a simple middleware::from_fn check from your earlier work.
- Your test needs three requests: admin without header, admin with, public without.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


