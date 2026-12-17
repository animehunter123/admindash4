
# 061 — Two Rivers, One Router

## Concept

Router::merge combines two routers' routes into one, letting features live in separate functions or modules.

## Task

Write two builder functions: pages() returning a router with GET / and GET /about, and api() returning one with GET /api/ping. Merge them into the served app. Then deliberately register the same path in both, rebuild, and read the panic message — merge refuses duplicate routes at startup, and that strictness is a feature worth meeting once.

## Starter

```rust
fn pages() -> axum::Router { todo!() }
fn api() -> axum::Router { todo!() }

// TODO: Router::new().merge(pages()).merge(api())
```

## Hints

- Conflicting routes panic when the router is built, not when a request arrives.
- Merge is the standard way main.rs stays small while features grow.
- After observing the panic, remove the duplicate — the lesson, not the crash, is the deliverable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


