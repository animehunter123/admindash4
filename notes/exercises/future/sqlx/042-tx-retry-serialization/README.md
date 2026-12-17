
# 042 — Retry, But Politely

## Concept

Transient transaction failures (serialization errors, deadlocks) are safe to retry as a whole unit of work.

## Task

Wrap a small transaction in a retry loop: on a serialization-style database error, roll back and try the whole thing again up to three times with a tiny sleep; on any other error, give up immediately. Log each attempt like a polite but persistent door-knocker.

## Starter

```rust
async fn with_retry(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    for attempt in 1..=3 {
        // TODO: run the tx; match the error kind to decide retry vs return
    }
    Ok(())
}
```

## Hints

- The retried unit must be the ENTIRE transaction — retrying one statement inside a dead transaction is impossible.
- Inspect the database error's code (Postgres SQLSTATE 40001 is serialization_failure) rather than matching message text.
- Retries need the work packaged as a closure or a helper function you can call again from scratch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


