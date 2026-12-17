
# 033 — Teach the Planner Some Statistics

## Concept

ANALYZE collects table statistics into sqlite_stat1 so the query planner can choose better indexes.

## Task

The planner keeps choosing the wrong index for a wildly skewed bookmarks table (one giant folder, many tiny ones). Run the suspicious query's plan, run ANALYZE, inspect the statistics table it populated, and run the plan again to see whether the planner changed its mind.

## Starter

```sql
-- big skewed bookmarks table: 9900 rows in folder 1, 100 spread over others
-- TODO: EXPLAIN QUERY PLAN a folder = 99 lookup
-- TODO: ANALYZE; then plan again
```

## Hints

- ANALYZE is one word, no arguments, and only needs re-running after big data changes.
- Inspect sqlite_stat1 to see the per-index statistics it gathered.
- On tiny tables the planner often ignores stats — use a realistically skewed dataset.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


