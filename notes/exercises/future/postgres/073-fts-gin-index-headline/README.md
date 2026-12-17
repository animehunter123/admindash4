
# 073 — Indexed Search with Headlines

## Concept

A GIN index on a stored tsvector column makes FTS fast; ts_headline() returns highlighted matching fragments.

## Task

Add a generated tsvector column to posts with a GIN index, rerun the ranked search to confirm the index plan, and return ts_headline snippets with <mark> around the hits.

## Starter

```sql
-- posts(id int, title text, body text)
-- TODO: ADD generated search_vector column + GIN index
-- TODO: search returning ts_headline(body, query, 'StartSel=<mark>, StopSel=</mark>')

```

## Hints

- GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || body)) STORED keeps it fresh.
- The query's vector expression must match the indexed expression.
- ts_headline needs the original text plus the tsquery, not the vector.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


