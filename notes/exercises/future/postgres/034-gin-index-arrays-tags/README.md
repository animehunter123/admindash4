
# 034 — GIN Meets the Tag Array

## Concept

GIN also indexes array columns, accelerating @>, && and ANY-style membership lookups.

## Task

A photos table has text[] tags: add a GIN index, then run 'photos tagged with both sunset and beach' before and after, comparing EXPLAIN ANALYZE output.

## Starter

```sql
-- photos(id int, tags text[])
-- TODO: EXPLAIN ANALYZE tags @> query, add GIN index, repeat
SELECT * FROM photos;
```

## Hints

- USING gin (tags) is the whole index definition.
- tags @> ARRAY['sunset','beach'] is the both-tags query.
- Note the Bitmap Index Scan node that appears after indexing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


