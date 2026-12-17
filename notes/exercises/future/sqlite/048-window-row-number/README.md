
# 048 — Top Three per Folder

## Concept

ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...) numbers rows within each group in a chosen order.

## Task

The homepage shows only the three newest bookmarks per folder. Use ROW_NUMBER() partitioned by folder and ordered by creation date to number each folder's bookmarks newest-first, then filter to the top three per folder — all in SQL, no application-side slicing.

## Starter

```sql
-- bookmarks(id, folder_id, title, created_at)
-- TODO: SELECT title, ROW_NUMBER() OVER (...) AS rn FROM bookmarks;
-- TODO: wrap in a CTE and keep rn <= 3
```

## Hints

- OVER() is what makes a normal aggregate-shaped call a window function.
- PARTITION BY restarts the numbering per folder; ORDER BY inside OVER decides who is first.
- Filter on the row number in an outer query or CTE — window functions cannot be filtered in the same WHERE.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


