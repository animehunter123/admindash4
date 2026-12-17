
# 076 — Back Up Like You Mean It

## Concept

The sqlite3 CLI .backup command copies a live database safely, respecting WAL and open transactions.

## Task

Copying a live database file with cp can capture a half-written mess. Use the CLI's .backup command to snapshot your bookmarks database to a dated filename, then open the snapshot and verify its contents match the original's row counts.

## Starter

```sql
-- in the sqlite3 CLI, connected to bookmarks.db
-- TODO: .backup 'backups/bookmarks-2026.db'
-- TODO: open the backup and SELECT COUNT(*) FROM bookmarks;
```

## Hints

- .backup takes the destination filename as its argument.
- .backup is safer than cp on a live database because it uses the backup API.
- Restore by simply opening the backup file — verify with a row count.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


