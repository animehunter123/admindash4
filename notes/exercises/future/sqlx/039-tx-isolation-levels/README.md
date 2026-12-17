
# 039 — Isolation: Choosing Your Bubble

## Concept

Transaction isolation levels (Read Committed, Repeatable Read, Serializable) trade concurrency for stronger consistency guarantees.

## Task

Two admins editing the same tree counter can lose each other's updates under the default level. Begin a transaction with an explicitly stronger isolation level using your database's syntax, redo the read-modify-write inside it, and note what the level promises about the race.

## Starter

```rust
// Postgres flavour:
// TODO: BEGIN ISOLATION LEVEL ... via the transaction's begin options or raw SQL
// SQLite flavour: note what its locking model gives you instead
```

## Hints

- sqlx exposes per-database transaction options (e.g. PgTransactionOptions) for isolation on some backends.
- Serializable can make transactions fail with serialization errors — retry becomes your problem (a later exercise).
- SQLite serializes writers by file lock, which is a different shape of the same promise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


