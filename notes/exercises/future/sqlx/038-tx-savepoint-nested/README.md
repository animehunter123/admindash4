
# 038 — Savepoints: Transactions All the Way Down

## Concept

begin() on an existing transaction creates a savepoint, letting an inner unit roll back without dooming the outer one.

## Task

Importing a folder of bookmarks should skip the one rotten link, not nuke the folder. Start an outer transaction, give each bookmark its own nested transaction (savepoint), roll back only the failures, and commit the survivors.

## Starter

```rust
async fn import(pool: &sqlx::PgPool, items: Vec<String>) -> sqlx::Result<()> {
    // TODO: outer tx; per item, nested tx with rollback on error
    Ok(())
}
```

## Hints

- Calling .begin() on a transaction (rather than the pool) is what creates the savepoint.
- Rolling back the nested transaction returns you to the savepoint, outer work intact.
- Keep a counter of imported vs skipped to report at the end.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


