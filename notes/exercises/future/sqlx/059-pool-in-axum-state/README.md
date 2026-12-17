
# 059 — One Pool for the Whole Tavern

## Concept

An Axum AppState holding a single pool shares it across all handlers via State extraction.

## Task

Wire the future admindash server: build the pool once in main, store it in AppState, and write two handlers (bookmark count, tag count) that each borrow it through State. Hammer both routes concurrently and confirm the pool size stays at your configured cap.

## Starter

```rust
#[derive(Clone)]
struct AppState { pool: sqlx::PgPool }
// TODO: two handlers taking State<AppState>, router, serve
```

## Hints

- Pools are cheap to clone — cloning a pool clones a handle, not the connections.
- Handlers take State(state): State<AppState> and reach state.pool.
- with_state on the Router is where the single instance enters every request.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


