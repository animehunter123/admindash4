
# 012 — Bolt On a Favicon Column

## Concept

ALTER TABLE ... ADD COLUMN appends a column to an existing table without rebuilding it.

## Task

Your bookmarks table is live and full of rows, and now every bookmark needs a favicon_url and a visit_count. Add both columns with ALTER TABLE, giving visit_count a default so the existing rows do not end up NULL.

## Starter

```sql
-- bookmarks(id, url, title) already exists and has rows
-- TODO: add favicon_url TEXT
-- TODO: add visit_count with a sensible DEFAULT
SELECT * FROM bookmarks LIMIT 3;
```

## Hints

- ADD COLUMN takes one column per ALTER statement in SQLite.
- A new column with a constant DEFAULT reads as that value for old rows.
- NOT NULL on a new column only works if you also give a non-NULL default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


