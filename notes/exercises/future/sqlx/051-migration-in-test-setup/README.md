
# 051 — Migrations Report for Test Duty

## Concept

Tests can run the same embedded migrations against a throwaway database so the schema under test is the real one.

## Task

Build a test helper that creates a fresh SQLite in-memory pool, runs sqlx::migrate!() against it, and hands it to a repository test. The test inserts and reads back a bookmark, trusting a schema it did not hand-write.

## Starter

```rust
async fn test_pool() -> sqlx::SqlitePool {
    // TODO: in-memory pool + migrate!().run(&pool)
    todo!()
}
#[tokio::test]
async fn roundtrip() { /* TODO */ }
```

## Hints

- sqlite::memory: gives every pool its own private database — perfect isolation, zero cleanup.
- migrate!() returns a Migrator whose .run() takes the pool.
- Hand-writing CREATE TABLE in tests is how test schemas quietly drift from production.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


