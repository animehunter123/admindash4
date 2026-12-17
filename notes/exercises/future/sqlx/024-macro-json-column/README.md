
# 024 — JSON in a Typed World

## Concept

A JSON/JSONB column maps to serde_json::Value, or to a struct via sqlx's JSON wrapper when the feature is enabled.

## Task

The future admindash stores each widget's config as JSONB — delightfully flexible, mildly chaotic. Fetch a widget's config with query!, read it as serde_json::Value, and print its 'refresh_seconds' key if present.

## Starter

```rust
async fn demo(pool: &sqlx::PgPool, id: i64) -> sqlx::Result<()> {
    // TODO: query! the config column, then poke at the Value
    Ok(())
}
```

## Hints

- serde_json::Value indexing with a string key returns Value::Null for missing keys instead of panicking.
- The runtime feature for JSON support must be enabled in Cargo.toml.
- For a typed struct instead, look at sqlx::types::Json<T> as the field type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


