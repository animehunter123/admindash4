
# 012 — query_as! Dresses Up

## Concept

sqlx::query_as!(Struct, ...) maps macro-checked query results onto your own named struct.

## Task

The future admindash admin panel lists users in fancy dress: id, name and role. Use query_as! to fetch all users ordered by name into a Vec of a User struct you define, and print how many came back.

## Starter

```rust
struct User { id: i64, name: String, role: String }
async fn demo(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: query_as! all users ordered by name
    Ok(())
}
```

## Hints

- Your struct does not need FromRow for the macro version — field names and types must match the columns instead.
- Column order in the SELECT should match the struct field order.
- If a column is nullable, the matching field must be Option<T> or the macro complains.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


