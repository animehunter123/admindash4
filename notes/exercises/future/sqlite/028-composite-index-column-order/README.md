
# 028 — Composite Index: Order Is the Whole Point

## Concept

A composite index (a, b) serves queries filtering on a, or on a then b, but not on b alone.

## Task

The bookmark list filters by folder and then by status, sorted by title. Create a composite index that matches that access pattern, then use query plans to show which of three queries — folder only, folder+status, status only — get to use it.

## Starter

```sql
-- TODO: CREATE INDEX ... ON bookmarks(folder_id, status, title);
-- TODO: EXPLAIN QUERY PLAN for the three filter shapes
```

## Hints

- Think of the index as a phone book sorted by the first column, then the second within it.
- Equality columns first, then the range/sort column is the usual recipe.
- A status-only query skipping the leading column generally cannot use the index.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


