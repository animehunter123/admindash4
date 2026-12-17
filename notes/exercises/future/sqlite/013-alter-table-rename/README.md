
# 013 — Rename Without the Drama

## Concept

ALTER TABLE ... RENAME TO and RENAME COLUMN change names while keeping the data.

## Task

The table called links is really bookmarks, and its column addr is really url — the naming debt ends today. Rename the table and the column, then run a SELECT to show the data survived the identity change untouched.

## Starter

```sql
-- links(id, addr, title) exists with rows
-- TODO: rename the table to bookmarks
-- TODO: rename addr to url
-- TODO: select from the renamed table
```

## Hints

- SQLite has two separate RENAME forms: one for the table, one per column.
- Modern SQLite updates references in views and triggers when you rename.
- Check .schema afterwards to confirm the new names stuck.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


