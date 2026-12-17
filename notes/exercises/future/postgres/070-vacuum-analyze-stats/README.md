
# 070 — VACUUM, ANALYZE, Happy Planner

## Concept

VACUUM reclaims dead tuples; ANALYZE refreshes planner statistics; autovacuum normally handles both.

## Task

Bulk-delete half a scratch table, observe stale statistics mislead a plan, then run VACUUM ANALYZE and show the plan and pg_stat_user_tables counts recovering.

## Starter

```sql
-- scratch_big(id int, payload text) -- bulk loaded then half deleted
-- TODO: EXPLAIN a count, VACUUM ANALYZE, EXPLAIN again
SELECT * FROM pg_stat_user_tables LIMIT 3;
```

## Hints

- n_dead_tup in pg_stat_user_tables shows the bloat.
- The planner trusts pg_class statistics — stale stats, strange plans.
- Plain VACUUM does not return space to the OS; VACUUM FULL does, with a lock.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


