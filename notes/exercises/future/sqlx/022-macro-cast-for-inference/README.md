
# 022 — Casting to Keep the Macro Happy

## Concept

Casting expressions in SQL (::type or CAST) steers the type the macro infers for computed columns.

## Task

Your query computes price_cents / 100.0 and the macro hands you a type you did not order. Add an explicit cast in the SELECT so the generated field is the floating-point type you actually want, and print a formatted price.

## Starter

```rust
async fn demo(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: query! selecting the division WITH a cast to the type you want
    Ok(())
}
```

## Hints

- Integer division in Postgres stays integer — the cast changes both the math and the inferred Rust type.
- Postgres spells it expr::float8; the portable CAST(expr AS ...) works too.
- Read the macro's suggested type in its error message before and after the cast.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


