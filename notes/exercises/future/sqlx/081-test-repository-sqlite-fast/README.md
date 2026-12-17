
# 081 — The Fast Lane: SQLite Repository Tests

## Concept

Repository functions generic over the backend (or written per-backend) can be tested against in-memory SQLite while production runs Postgres.

## Task

Take a bookmark repository written for SQLite and run its full test suite against sqlite::memory: pools — one fresh pool per test. Time the suite, then list in a comment which Postgres-only features (if any) would make this fast lane a lie for this repository.

## Starter

```rust
async fn repo() -> (sqlx::SqlitePool, BookmarkRepo) {
    // TODO: memory pool + migrations + repo
    todo!()
}
```

## Hints

- In-memory SQLite plus migrations per test is still milliseconds — measure before believing.
- RETURNING, enums and JSONB are the usual Postgres-isms that break portability.
- sqlx's AnyPool exists, but per-backend repos with shared tests are the common honest answer.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


