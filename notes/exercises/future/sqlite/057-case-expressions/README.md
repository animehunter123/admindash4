
# 057 — CASE: Labels Computed in SQL

## Concept

CASE WHEN ... THEN ... ELSE ... END computes a value per row inside any SELECT.

## Task

The dashboard labels bookmarks as 'hit' (50+ visits), 'warming' (10–49) or 'dusty' (under 10). Write one query that labels each bookmark with CASE, and a second that counts how many bookmarks fall in each tier using CASE inside aggregates.

## Starter

```sql
-- bookmarks(title, visit_count)
-- TODO: SELECT title, CASE WHEN visit_count >= 50 THEN 'hit' ... END AS tier
-- TODO: one summary row counting each tier with SUM(CASE ...)
```

## Hints

- CASE is an expression — it can sit in SELECT, ORDER BY or even inside SUM().
- SUM(CASE WHEN ... THEN 1 ELSE 0 END) counts matching rows without a filter.
- Keep an ELSE so unexpected values do not silently become NULL.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


