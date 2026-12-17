
# 015 — The Confident Bang

## Concept

In query! output expressions, appending ! to a column expression (col!) tells the macro the value is never NULL, overriding its inference.

## Task

A reporting query computes COALESCE(nickname, name) AS display_name, but the macro still thinks display_name might be NULL and hands you an Option. Use the bang override in the SELECT so the generated field is a plain String, and print it without unwrapping.

## Starter

```rust
async fn demo(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: query! with COALESCE(...) and a ! override on the alias
    Ok(())
}
```

## Hints

- The override lives inside the SQL: write the expression, then AS, then the alias with the marker attached in sqlx's syntax.
- Look up the exact spelling — it resembles Rust's own punctuation for 'trust me'.
- Only override when the SQL truly guarantees non-NULL, or you have built a runtime surprise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


