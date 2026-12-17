
# 041 — The Counter Race

## Concept

UPDATE ... SET n = n + 1 inside a transaction is atomic per statement, unlike a separate SELECT then UPDATE.

## Task

A click counter incremented by 'read it, add one, write it back' loses clicks when two requests race. Rewrite the increment as a single UPDATE statement inside a transaction, then run two concurrent tasks doing 50 increments each and demand exactly 100 at the end.

## Starter

```rust
async fn bump(pool: &sqlx::PgPool, id: i64) -> sqlx::Result<()> {
    // TODO: one UPDATE statement, no prior SELECT of the counter
    Ok(())
}
```

## Hints

- The database can increment its own column — the value never needs to visit Rust.
- tokio::join! or spawned tasks give you the concurrency to expose the old bug first; keep the buggy version to watch it fail.
- rows_affected tells you whether the bookmark existed at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


