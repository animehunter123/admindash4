
# 065 — \copy: CSV In, CSV Out

## Concept

\copy moves CSV between local files and tables client-side, unlike server-side COPY which uses server paths.

## Task

Export the bookmarks table to bookmarks.csv with headers, empty the table, then \copy it back in and verify the row count matches the original.

## Starter

```sql
-- In psql: \copy bookmarks TO 'bookmarks.csv' CSV HEADER
-- TODO: TRUNCATE, \copy FROM, SELECT count(*)
SELECT count(*) FROM bookmarks;
```

## Hints

- \copy runs in psql, so relative paths are on YOUR machine.
- Column order in the CSV must match the table or name the columns.
- Keep the CSV — it is your before/after evidence.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


