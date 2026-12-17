
# 069 — Prove the Index Earns Its Keep

## Concept

EXPLAIN ANALYZE with BUFFERS shows real row counts, timings and buffer hits so index claims can be verified.

## Task

Pick your slowest earlier query: capture its plan, add the index you believe helps, capture the new plan, and write a three-line verdict comparing cost, actual time and buffers read.

## Starter

```sql
-- TODO: EXPLAIN (ANALYZE, BUFFERS) <slow query>;
-- TODO: CREATE INDEX ...; EXPLAIN (ANALYZE, BUFFERS) again
-- Verdict goes in comments

```

## Hints

- Compare 'actual time' and shared read blocks, not just the planner's cost estimate.
- Run the query twice — first runs may pay cache-warming costs.
- Seq Scan on a big table for a selective filter is the classic smell.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


