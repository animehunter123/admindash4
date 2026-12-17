
# 036 — Moving House Atomically

## Concept

A transaction begun from the pool runs several statements on one connection; commit persists all, rollback discards all.

## Task

Moving a bookmark from Bookmarks to Administrative means deleting it from one tree table and inserting it into the other — half-done is the worst outcome. Wrap both statements in one transaction so the bookmark is never in two trees or none.

## Starter

```rust
async fn move_bookmark(pool: &sqlx::PgPool, id: i64) -> sqlx::Result<()> {
    // TODO: begin, delete, insert, commit
    Ok(())
}
```

## Hints

- Statements inside the transaction execute on &mut *tx, not on the pool.
- Every ? before commit is a free rollback — dropping an uncommitted transaction rolls it back.
- The insert needs the row's data: fetch it inside the same transaction before deleting.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


