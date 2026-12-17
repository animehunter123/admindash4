
# 065 — Onion Layers, Correct Order

## Concept

Layer execution order is reverse to registration intuition: the last layer added is the outermost wrapper around the router.

## Task

Stack TraceLayer, a 2-second TimeoutLayer and CompressionLayer on one app, add a slow handler sleeping 3 seconds, and test it times out while a fast handler answers compressed-or-plain 200 — with a comment stating the actual wrap order.

## Starter

```rust
// TODO: Router::new()...layer(TimeoutLayer).layer(TraceLayer)...
async fn slow() -> &'static str { tokio::time::sleep(Duration::from_secs(3)).await; "late" }
```

## Hints

- TimeoutLayer lives in tower_http::timeout in recent tower-http versions.
- ServiceBuilder::layer composes several layers in a stated order if chaining confuses.
- The timeout test should use oneshot so no real server waits around.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


