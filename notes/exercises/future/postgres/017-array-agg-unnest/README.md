
# 017 — Unnest the Picnic

## Concept

unnest() explodes an array into rows; array_agg() folds rows back into an array.

## Task

Explode every lunchbox's snacks into one row per snack with a count of how often each snack appears across all boxes, then re-pack the distinct snacks into a single sorted array.

## Starter

```sql
-- lunchboxes(id int, snacks text[])
-- TODO: unnest + GROUP BY count, then array_agg of distinct snacks
SELECT * FROM lunchboxes;
```

## Hints

- Use unnest(snacks) in the FROM clause or SELECT list.
- GROUP BY the unnested value and COUNT(*).
- array_agg(DISTINCT snack ORDER BY snack) re-packs neatly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


