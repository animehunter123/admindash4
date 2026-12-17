
# 077 — Tests That Clean Up After Themselves

## Concept

Wrapping each test's work in a transaction that is rolled back at the end isolates tests without deletes.

## Task

Without #[sqlx::test], build the poor-man's version: a helper that begins a transaction, hands it to the test body, and rolls it back at the end. Run two tests that both insert a bookmark with id 1 and show them passing side by side.

## Starter

```rust
async fn in_rolled_back_tx(pool: &sqlx::PgPool) { // TODO: begin tx, insert, assert, rollback
}
#[tokio::test] async fn a() { todo!() }
#[tokio::test] async fn b() { todo!() }
```

## Hints

- The repository functions must accept the transaction as executor for this to work — remember the baton-passing exercise.
- Rollback at the end is explicit here; dropping would also do it, but explicit reads better in a test.
- Two tests sharing one database file is exactly the situation this pattern rescues.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


