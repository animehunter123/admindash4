
# 048 — MATERIALIZED: Pinning the Plan

## Concept

AS MATERIALIZED / AS NOT MATERIALIZED hint whether a CTE is computed once and stored, or inlined into the main query.

## Task

Take an expensive CTE used twice in one query: run EXPLAIN ANALYZE both ways (default, MATERIALIZED, NOT MATERIALIZED) and record which wins and why, in comments.

## Starter

```sql
-- orders(customer text, amount numeric) -- large!
-- TODO: one query, three CTE variants, EXPLAIN ANALYZE each
SELECT * FROM orders LIMIT 1;
```

## Hints

- Since PG12 CTEs are inlined when referenced once — materialization is a choice, not a default.
- A CTE referenced twice is a good candidate for MATERIALIZED.
- Trust the timings on your data, not folklore.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


