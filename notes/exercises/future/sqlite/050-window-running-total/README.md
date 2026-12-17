
# 050 — The Running Total

## Concept

SUM(x) OVER (PARTITION BY ... ORDER BY ...) computes a running total that resets per partition.

## Task

A stats table holds daily visit counts per folder and the chart wants a cumulative line. Write a query that shows each day's count alongside the running total for that folder up to and including that day, with the running total restarting for each folder.

## Starter

```sql
-- visits(day TEXT, folder_id INTEGER, count INTEGER)
-- TODO: SELECT day, count, SUM(count) OVER (...) AS running FROM visits;
```

## Hints

- A windowed SUM with ORDER BY accumulates row by row instead of collapsing rows like GROUP BY.
- The default frame ends at the current row — that is what makes it 'running'.
- Keep the detail rows visible: window functions do not collapse anything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


