
# 082 — The Fixture Admin

## Concept

A shared fixture can seed relational graphs (user -> trees -> bookmarks) in dependency order for handler-level tests.

## Task

Build one fixture file that seeds the full little world: the operator user, both trees, three bookmarks and their tags, in an order foreign keys allow. Then write a handler test that logs in as that operator (or calls the repository as them) and lists exactly their world.

## Starter

```rust
-- fixtures/world.sql
-- TODO: user, then trees, then bookmarks, then tags + joins
#[sqlx::test(fixtures("world"))] async fn world_test(pool: sqlx::PgPool) { todo!() }
```

## Hints

- Insert parents before children; the foreign keys are your ordering checklist.
- Fixed ids in fixtures make assertions readable ('bookmark 2 has tag rust').
- One world fixture reused by ten tests beats ten bespoke setups — until tests need different worlds; note where that line is.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


