
# 094 — Slow Query Detective

## Concept

Optimization workflow: reproduce a slow query, read EXPLAIN QUERY PLAN, add the index the plan asks for, re-measure.

## Task

A bookmark search over 200,000 rows takes seconds. Play detective: capture the baseline timing and query plan, form a hypothesis, apply exactly one fix (an index or a query rewrite), and re-measure. Repeat until the search is under 50ms and write up the evidence trail in comments.

## Starter

```sql
-- bookmarks(200k rows), folders, tags — search by title substring + folder filter, sorted
-- TODO: baseline timing + plan
-- TODO: one fix at a time: index, then plan again
```

## Hints

- Time with .timer on in the CLI, on data big enough to matter (generate rows with a recursive CTE).
- The usual suspects: a SCAN on a big table, a temp B-tree for ORDER BY, a join without an index on the join key.
- Change one thing at a time and record before/after timings in comments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


