
# 074 — Checkpoint: Fold the WAL Away

## Concept

PRAGMA wal_checkpoint(TRUNCATE) folds the -wal file back into the main database and shrinks it.

## Task

After a bulk import, your database's -wal file is fatter than the database itself. Measure it, force a truncating checkpoint, measure again, and record what the checkpoint pragma reported about pages moved.

## Starter

```sql
-- WAL database from exercise 73, after many writes
-- TODO: ls the -wal file size
-- TODO: PRAGMA wal_checkpoint(TRUNCATE);
-- TODO: ls again and report the pragma's three numbers
```

## Hints

- Checkpoints happen automatically around 1000 pages, but you can force one anytime.
- The pragma returns (busy, log_pages, checkpointed_pages) — read all three columns.
- Closing the last connection cleanly also checkpoints; killing a process does not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


