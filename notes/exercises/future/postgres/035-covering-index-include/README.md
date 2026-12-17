
# 035 — INCLUDE: The Covering Trick

## Concept

INCLUDE adds payload columns to an index so queries can be answered index-only without heap visits.

## Task

Orders are always looked up by customer and only need status and total: build an index on customer_id INCLUDE (status, total) and achieve an Index Only Scan for the lookup query.

## Starter

```sql
-- orders(id int, customer_id int, status text, total numeric)
-- TODO: CREATE INDEX ... INCLUDE (...)
-- TODO: EXPLAIN ANALYZE the lookup; check for Index Only Scan

```

## Hints

- INCLUDE columns are stored but not sorted or searchable.
- Run VACUUM or ANALYZE so the visibility map lets index-only scans happen.
- Select exactly the indexed + included columns, nothing more.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


