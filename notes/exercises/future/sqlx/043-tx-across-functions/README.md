
# 043 — Passing the Transaction Baton

## Concept

Functions can borrow &mut Transaction to compose one atomic operation out of reusable pieces.

## Task

Refactor: write insert_bookmark and insert_tag_link as functions that each take a mutable transaction reference, then a third function that begins the transaction, calls both, and commits. The pieces must be unusable with a bare pool — the type signature is the baton pass.

## Starter

```rust
async fn insert_bookmark(tx: &mut sqlx::Transaction<'_, sqlx::Postgres>, /* ... */) -> sqlx::Result<i64> { todo!() }
// TODO: insert_tag_link with the same tx parameter, then the orchestrator
```

## Hints

- Executors in sqlx accept &mut *tx — deref the transaction to run queries on it.
- Lifetime annotations on Transaction tie it to the pool borrow; let compiler errors guide the exact spelling.
- This pattern is how a repository layer stays composable without nested transactions everywhere.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


