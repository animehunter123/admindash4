
# 043 — Passing State Downstairs

## Concept

A nested router can receive its own state via its own with_state, independent of the outer router's state.

## Task

Build an outer app whose GET / returns "lobby", and nest an inner router at /shop whose handlers use their own state: a shop-name String. GET /shop/name returns the shop name from the inner state. Two routers, two states, no stepping on each other.

## Starter

```rust
let shop = axum::Router::new()
    .route("/name", axum::routing::get(shop_name))
    .with_state("Pretzel Hut".to_string());
// TODO: nest shop at /shop into the outer app
```

## Hints

- Router::nest("/shop", shop) mounts the inner router; its paths are relative to the prefix.
- Each router's with_state applies to its own handlers only.
- The outer router needs no state at all for its lobby handler.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


