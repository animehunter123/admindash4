
# 063 — Closing Time at the Pool

## Concept

pool.close() stops new acquisitions and waits for outstanding connections to return before shutdown completes.

## Task

Give the server a tidy exit: after the shutdown signal, close the pool and log how long graceful closing took. Start one deliberately slow query just before closing to watch close() wait for it like a patient lifeguard.

## Starter

```rust
// TODO: tokio::signal::ctrl_c().await; pool.close().await; log elapsed
```

## Hints

- close() is async precisely because waiting is involved.
- Handlers still running when close begins finish their work; new ones fail to acquire.
- Pair this with the server's own graceful shutdown so requests drain before the pool does.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


