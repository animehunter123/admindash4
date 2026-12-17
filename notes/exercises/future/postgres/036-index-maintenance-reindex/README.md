
# 036 — REINDEX Spring Cleaning

## Concept

REINDEX rebuilds a bloated or corrupted index; CREATE INDEX CONCURRENTLY builds without locking writes.

## Task

On a scratch table, create an index the normal way and a second one CONCURRENTLY, note which one blocks writes (test with a second psql session if you can), then REINDEX the first and inspect sizes with pg_relation_size.

## Starter

```sql
-- scratch(id int, payload text)
-- TODO: two CREATE INDEX variants, REINDEX, size SELECTs
SELECT pg_relation_size('scratch');
```

## Hints

- CONCURRENTLY cannot run inside a transaction block.
- pg_indexes lists a table's indexes for reference.
- Compare pg_relation_size before/after REINDEX in bytes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


