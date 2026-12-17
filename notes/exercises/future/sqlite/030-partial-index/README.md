
# 030 — Index Only the Rows You Care About

## Concept

A partial index (CREATE INDEX ... WHERE) indexes only rows matching a predicate, staying small and fast.

## Task

Ninety percent of bookmarks are archived and never searched, but the active ones need a snappy title index. Create a partial index on title covering only rows where archived = 0, and check with a query plan that an active-bookmark title search uses it while an archived search does not.

## Starter

```sql
-- bookmarks(id, title, archived)
-- TODO: CREATE INDEX ... ON bookmarks(title) WHERE archived = 0;
-- TODO: EXPLAIN QUERY PLAN both an active and an archived lookup
```

## Hints

- The query's WHERE must imply the index's WHERE for SQLite to use it.
- Partial indexes shine for soft-delete flags, status columns and sparse values.
- Compare index size via dbstat or page counts if you want the savings in numbers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


