
# 013 — One Number to Rule the Count

## Concept

sqlx::query_scalar! returns a single column of a single type, checked at compile time.

## Task

The dashboard header wants one lonely number: how many bookmarks live in the Bookmarks tree. Use query_scalar! with a COUNT query and print the number like it owns the place.

## Starter

```rust
async fn demo(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: query_scalar! a COUNT of bookmarks
    Ok(())
}
```

## Hints

- COUNT(*) in Postgres comes back as i64, not i32 — let the macro error teach you if you guess wrong.
- query_scalar! skips the record struct entirely; the value is the column itself.
- fetch_one is still how you run it against the pool.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


