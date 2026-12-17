
# 037 — The ? Escape Hatch

## Concept

Returning early with ? from a function holding a transaction rolls it back automatically when the transaction value is dropped.

## Task

Write a create_tagged_bookmark function that inserts a bookmark, then its tags, returning sqlx::Result. Feed it a duplicate tag on purpose and prove — by counting rows afterwards — that the bookmark insert vanished too.

## Starter

```rust
async fn create_tagged(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: tx, insert bookmark, insert tags (one duplicate!), commit
    unreachable!()
}
```

## Hints

- No explicit rollback call is needed on the error path; scope exit does it.
- The proof is a SELECT COUNT after the failure, run outside the dead transaction.
- Notice commit() is the only statement that can also fail at the very end — it consumes the transaction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


