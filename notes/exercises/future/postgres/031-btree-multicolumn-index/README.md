
# 031 — Two-Column Treasure Map

## Concept

A multicolumn B-tree index serves queries filtering on its leftmost prefix, in declared column order.

## Task

Index a huge concerts table on (city, starts_at): show with EXPLAIN which of three queries (city only; city+date; date only) use the index and explain the odd one out in a comment.

## Starter

```sql
-- concerts(id int, city text, starts_at timestamptz, band text)
-- TODO: CREATE INDEX on (city, starts_at)
-- TODO: EXPLAIN three SELECTs

```

## Hints

- Leftmost prefix: (city) and (city, starts_at) match; (starts_at) alone does not.
- Look for 'Index Scan' vs 'Seq Scan' in the plans.
- Small tables may seq-scan anyway — generate enough rows first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


