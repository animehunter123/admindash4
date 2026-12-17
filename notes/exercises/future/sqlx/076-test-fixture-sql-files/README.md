
# 076 — Fixtures: Pre-Cooked Rows

## Concept

#[sqlx::test(fixtures("..."))] runs named .sql fixture files against the test database before the test body.

## Task

Stop hand-inserting the same three bookmarks in every test. Put them in a fixtures file, declare it on a #[sqlx::test], and write a search test that simply assumes the bookmarks are already there, like furniture.

## Starter

```rust
-- fixtures/bookmarks.sql (under tests/fixtures/)
-- TODO: INSERT three bookmarks
#[sqlx::test(fixtures("bookmarks"))]
async fn search_finds_seeded(pool: sqlx::PgPool) { todo!() }
```

## Hints

- Fixture paths resolve relative to the tests/fixtures directory by default.
- Multiple fixtures can be listed and run in order — seed trees before bookmarks that reference them.
- Fixtures are plain SQL: if it runs in psql, it runs here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


