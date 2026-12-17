
# 027 — Index the Column You Actually Query

## Concept

CREATE INDEX on a foreign key column turns per-folder bookmark lookups from scans into seeks.

## Task

Listing one folder's bookmarks reads the whole bookmarks table every time. Create an index on bookmarks(folder_id), then compare the query plan for the per-folder SELECT before and after (exercise 32 will formalize reading plans — today, just see the difference).

## Starter

```sql
-- bookmarks(id, folder_id, url, title) with a few thousand rows helps
-- TODO: SELECT ... WHERE folder_id = 7;  (note the plan)
-- TODO: CREATE INDEX ... ON bookmarks(folder_id);
-- TODO: same SELECT again
```

## Hints

- SQLite does not automatically index foreign key columns — you must ask.
- EXPLAIN QUERY PLAN prefixes the SELECT to reveal SCAN vs SEARCH.
- Generate bulk rows with a recursive CTE if your table is too small to show a difference.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


