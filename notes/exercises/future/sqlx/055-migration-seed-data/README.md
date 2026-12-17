
# 055 — Seeds Are Not Migrations (But Live Nearby)

## Concept

Seed data (default users, example bookmarks) belongs in idempotent seed code or a seed migration guarded to run once.

## Task

admindash seeds an operator account and example bookmarks. Implement seeding as a function run after migrations that inserts the defaults ONLY when the users table is empty, then call it twice in a test to prove the second run added nothing.

## Starter

```rust
async fn seed_if_empty(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: count users; insert defaults only when zero
    Ok(())
}
```

## Hints

- Guarding by emptiness beats ON CONFLICT here because 'already seeded, then admin deleted everything' is a different state from 'never seeded' — decide which you want.
- Seeds in migrations can never change; seeds in code can grow with the app.
- The test's second call is the whole point: idempotence is a behavior, not a hope.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


