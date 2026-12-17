
# 011 — Your First query!

## Concept

sqlx::query! runs a literal SQL string and generates an anonymous record struct checked against the database at compile time.

## Task

When admindash grows a real database, its bookmark counter will want proof at compile time. Use query! to select the title and url of one bookmark by id and print both fields off the generated record — no struct of your own allowed.

## Starter

```rust
use sqlx::PgPool;
async fn demo(pool: &PgPool, id: i64) -> sqlx::Result<()> {
    // TODO: query! for title and url of the bookmark with this id
    Ok(())
}
```

## Hints

- The macro takes the SQL string first, then each bind value as a separate argument.
- The result row is an anonymous struct whose fields are named after your columns.
- fetch_one(&pool) works on the value the macro returns, just like a runtime query.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


