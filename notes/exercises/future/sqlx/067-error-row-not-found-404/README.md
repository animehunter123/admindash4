
# 067 — RowNotFound Walks Into a 404

## Concept

fetch_one on zero rows yields sqlx::Error::RowNotFound, which the app maps to its NotFound/404 outcome.

## Task

Write get_bookmark(id) so a missing id produces your AppError::NotFound instead of a raw sqlx error bubbling up as a 500. Test both a real id and an id belonging to a bookmark that exists only in your imagination.

## Starter

```rust
async fn get_bookmark(pool: &sqlx::PgPool, id: i64) -> Result<Bookmark, AppError> {
    // TODO: fetch_one, then translate the RowNotFound case
    todo!()
}
```

## Hints

- Match on the error after the call, or use fetch_optional and map None — both roads reach NotFound.
- fetch_optional returning Ok(None) is often the cleaner translation point than matching error variants.
- A 404 for a missing row and a 500 for a dead database must never share a code path.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


