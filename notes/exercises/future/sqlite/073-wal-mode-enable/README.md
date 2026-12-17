
# 073 — WAL: Readers and Writers, Coexisting

## Concept

PRAGMA journal_mode = WAL lets readers and one writer proceed concurrently, storing changes in a -wal sidecar file.

## Task

The bookmark app stalls whenever a write happens because the rollback journal locks readers out. Switch the database to WAL mode, verify the mode stuck, and demonstrate a second connection reading happily while the first holds an open write transaction.

## Starter

```sql
PRAGMA journal_mode;      -- what is it now?
-- TODO: switch to WAL
PRAGMA journal_mode;      -- verify
-- TODO: open a second connection and read while one writes
```

## Hints

- The pragma returns the mode actually set — check it says wal.
- WAL is persistent for the database file, unlike most pragmas.
- Look for the -wal and -shm files next to your database while a connection is open.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


