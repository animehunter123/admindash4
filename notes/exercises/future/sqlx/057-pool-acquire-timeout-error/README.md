
# 057 — The Pool Is Full, Please Hold

## Concept

When all connections are busy past acquire_timeout, acquiring fails with sqlx::Error::PoolTimedOut.

## Task

Create a pool with max_connections(1), check out its only connection and hold it, then try to run a query and meet PoolTimedOut face to face. Match on the error and print a friendly 'the kitchen is slammed, try again' message instead of a stack of shame.

## Starter

```rust
// TODO: pool with 1 connection; let _held = pool.acquire().await?;
// TODO: attempt a query, match the error variant
```

## Hints

- Holding the acquired connection in a variable is the whole trick — drop it and the pool frees up.
- PoolTimedOut is a distinct variant on sqlx::Error, made for exactly this match.
- Shorten acquire_timeout so the experiment does not take all afternoon.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


