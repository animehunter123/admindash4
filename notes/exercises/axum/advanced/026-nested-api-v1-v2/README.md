
# 026 — Two Versions Walk Into a Nest

## Concept

Router::nest can mount two sibling sub-routers so /api/v1 and /api/v2 evolve independently.

## Task

Build v1_routes() returning {name: String} as plain text and v2_routes() returning it as Json, then nest both under /api/v1 and /api/v2 on one app so the same handler name never collides.

## Starter

```rust
fn v1_routes() -> Router { todo!() }
fn v2_routes() -> Router { todo!() }
// TODO: nest both under /api
```

## Hints

- nest() takes the prefix and a whole Router, not a handler.
- Handlers inside a nest write their paths relative to the prefix.
- Give each version its own routes function so they can drift apart later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


