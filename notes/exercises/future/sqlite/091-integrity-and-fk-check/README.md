
# 091 — Health Checks for a Database File

## Concept

PRAGMA integrity_check and foreign_key_check audit a database file for corruption and orphan rows.

## Task

After a bulk import done with foreign keys off, you suspect orphans. Run integrity_check and foreign_key_check on your database, deliberately introduce one orphan bookmark first so you can see exactly what a violation row looks like, then clean it up and show both checks passing.

## Starter

```sql
PRAGMA integrity_check;
PRAGMA foreign_key_check;
-- TODO: import with foreign_keys OFF, create an orphan, re-run the checks
```

## Hints

- integrity_check returns 'ok' or a list of problems — one row per issue.
- foreign_key_check lists every row violating a foreign key, which matters after pragma-off imports.
- Run both on a deliberately damaged copy, never on your only copy.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


