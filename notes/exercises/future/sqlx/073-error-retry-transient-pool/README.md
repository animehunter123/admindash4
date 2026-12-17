
# 073 — Transient Errors Get One More Chance

## Concept

PoolTimedOut and IO errors are often transient; a bounded retry with backoff suits them, unlike constraint violations.

## Task

Write a helper that runs an async database operation and retries up to three times ONLY on PoolTimedOut or IO-flavored errors, sleeping a little longer each time. Feed it a fake operation that fails twice then succeeds, and one that fails with a unique violation, and show their different fates.

## Starter

```rust
async fn retry<T, F, Fut>(mut op: F) -> Result<T, sqlx::Error>
where F: FnMut() -> Fut, Fut: std::future::Future<Output = Result<T, sqlx::Error>> { todo!() }
```

## Hints

- Matching error variants to decide retryability is the same skill as mapping them to HTTP statuses.
- Retrying a unique violation three times produces the same violation three times, slower.
- The fake operation can be a closure with a counter — no database required for the logic test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


