
# 044 — The Lock Upgrade Trap

## Concept

A deferred transaction that reads then writes can hit SQLITE_BUSY at upgrade time; choosing the transaction mode deliberately avoids it.

## Task

A read-then-write pattern (read a counter, increment it) intermittently fails under load with lock errors. Reproduce the shape with two connections, explain in comments why the deferred transaction's lock upgrade is the fragile moment, and show the immediate-transaction version surviving the same interleaving.

## Starter

```sql
-- scenario script: SELECT a counter, then UPDATE it based on the value
-- TODO: run it under BEGIN; and note where a second connection breaks it
-- TODO: run it under BEGIN IMMEDIATE; and compare
```

## Hints

- Reading first under DEFERRED holds only a SHARED lock; upgrading to write can deadlock against another reader-turned-writer.
- WAL mode (exercise 73) changes this picture for readers — note the connection in a comment.
- The fix for read-then-write units of work is usually BEGIN IMMEDIATE.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


