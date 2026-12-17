
# 080 — Migration Dress Rehearsal

## Concept

A test that migrates an empty database and then exercises the schema catches broken migrations before production does.

## Task

Write a test that starts from a brand-new SQLite file, runs ALL migrations via the Migrator, then runs a smoke insert/select against every table. Delete one character from a migration's SQL in a scratch copy and watch the test catch what code review would not.

## Starter

```rust
#[tokio::test]
async fn migrations_build_a_working_schema() {
    // TODO: temp file pool, migrate!().run, smoke queries per table
}
```

## Hints

- A temp file (not :memory:) proves the on-disk path your app really uses; either is defensible — say which you picked and why.
- sqlx::migrate!() embeds the files at compile time, so the scratch-copy sabotage needs its own copy of the tree.
- Smoke-test behavior (insert + read back), not just 'migration did not error'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


