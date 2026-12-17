
# 088 — Index Only the Living

## Concept

A partial index WHERE deleted_at IS NULL keeps indexes small when most queries only touch live rows.

## Task

On the soft-deleting posts table, index title searches over live posts only, compare its size with a full index via pg_relation_size, and confirm the board's front-page query can use the partial index.

## Starter

```sql
-- posts(..., deleted_at timestamptz)
-- TODO: CREATE INDEX ... WHERE deleted_at IS NULL, plus a full index to compare
-- TODO: pg_relation_size both; EXPLAIN the front-page query

```

## Hints

- The query's WHERE must imply the index predicate for the planner to use it.
- Soft-deleted rows simply never enter this index.
- Size difference grows with the share of deleted rows.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


