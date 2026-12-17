
# 058 — Nobody Panics in Production (Visibly)

## Concept

tower-http's CatchPanicLayer converts a handler panic into a 500 response instead of dropping the connection.

## Task

Add a deliberately panicking test-only handler, wrap the router in CatchPanicLayer, and test that the request returns 500 while a neighboring route still answers normally afterwards.

## Starter

```rust
use tower_http::catch_panic::CatchPanicLayer;
async fn boom() -> &'static str { panic!("kaboom") }
// TODO: layer the app, test 500 + recovery
```

## Hints

- CatchPanicLayer::new() is the layer; the panic payload can customize the response.
- The test process survives because the layer catches per-request.
- Keep the panicking handler clearly named so nobody ships it by accident.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


