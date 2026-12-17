
# 053 — CTEs: Subqueries with Names

## Concept

WITH name AS (SELECT ...) names a subquery so the main query reads top-down like a story.

## Task

A report needs 'bookmarks added in the last 30 days, counted per folder', and the nested-subquery draft is unreadable. Rewrite it with a CTE that first isolates recent bookmarks and then aggregates them, and confirm the results match the subquery version.

## Starter

```sql
-- TODO: WITH recent AS (SELECT ... WHERE created_at >= date('now','-30 days'))
-- TODO: SELECT folder_id, COUNT(*) FROM recent GROUP BY folder_id;
```

## Hints

- A CTE is referenced like a table in the main SELECT.
- Chain multiple CTEs with commas: WITH a AS (...), b AS (...).
- SQLite also allows WITH RECURSIVE — that is exercise 54's main event.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


