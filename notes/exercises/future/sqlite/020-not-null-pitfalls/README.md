
# 020 — The NULL That Slipped Through

## Concept

NOT NULL rejects missing values, but a nullable column with a UNIQUE constraint still admits many NULLs.

## Task

A tags table allows rows with no name at all, which makes the tag cloud look haunted. Investigate: create a table with a UNIQUE but nullable name column, insert two NULL names successfully, then rebuild the table properly with NOT NULL and show the same inserts now fail.

## Starter

```sql
CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT UNIQUE);
-- TODO: insert two rows with NULL name — what happens?
-- TODO: rebuild with NOT NULL and retry
```

## Hints

- In SQLite (and standard SQL) NULL never equals NULL, so UNIQUE lets NULLs repeat.
- Rebuilding means: create new table, copy data, drop old, rename.
- Decide deliberately which columns may be NULL; do not let it happen by accident.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


