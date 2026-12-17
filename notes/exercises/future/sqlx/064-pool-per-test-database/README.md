
# 064 — Every Test Gets Its Own Pool Party

## Concept

#[sqlx::test] creates a dedicated test database per test and runs migrations automatically (Postgres/MySQL).

## Task

Annotate a test with #[sqlx::test] so it receives a fresh, migrated PgPool as an argument, insert a bookmark, and assert the count is exactly 1 — trusting that no other test's data can possibly be in there.

## Starter

```rust
#[sqlx::test]
async fn lonely_bookmark(pool: sqlx::PgPool) {
    // TODO: insert one bookmark, assert count == 1
}
```

## Hints

- The pool parameter type is how the macro knows what to build for you.
- The macro needs DATABASE_URL at test-compile/run time to create sibling databases.
- This replaces hand-rolled setup/teardown: the test database is dropped afterwards.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


