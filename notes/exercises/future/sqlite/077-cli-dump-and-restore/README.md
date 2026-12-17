
# 077 — Dump It, Restore It, Diff It

## Concept

.dump writes the whole database as SQL text; feeding that file to a fresh database restores it.

## Task

A SQL-text dump is the most portable backup of all. Dump your bookmarks database to a .sql file, restore it into a brand-new database file, and diff the two databases' schemas and row counts to prove the resurrection is complete.

## Starter

```sql
-- sqlite3 CLI session
-- TODO: .output dump.sql / .dump / .output stdout
-- TODO: quit, restore into fresh.db, compare tables
```

## Hints

- .output file.sql redirects .dump output; .output stdout restores your terminal.
- The restore is just sqlite3 new.db < dump.sql.
- Compare .schema and a few counts between original and restored copies.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


