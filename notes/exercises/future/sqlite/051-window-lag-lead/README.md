
# 051 — Yesterday Versus Today

## Concept

LAG() and LEAD() OVER read a column from the previous or next row in the window order.

## Task

'Visits went up by 12 yesterday' should be a query, not mental arithmetic. From a daily visits table, produce each day, its count, and the change versus the previous day using LAG(), handling the first day gracefully.

## Starter

```sql
-- visits(day, count) one folder only
-- TODO: SELECT day, count, count - LAG(count) OVER (...) AS change FROM visits;
```

## Hints

- LAG(points) OVER (ORDER BY day) pairs each day with yesterday's value in the same row.
- The first row's LAG is NULL unless you pass a default as the second argument.
- Differences are just value - LAG(value) in the same SELECT.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


