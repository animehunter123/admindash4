
# 050 — Rank, Dense Rank, Photo Finish

## Concept

rank() skips numbers after ties; dense_rank() does not; row_number() never ties.

## Task

Score a baking contest with deliberate tied scores: show all three ranking functions side by side per baker and write a comment explaining each column's behavior at the tie.

## Starter

```sql
-- bakers(name text, score int)
-- TODO: SELECT name, score, row_number/rank/dense_rank OVER (...)
SELECT * FROM bakers;
```

## Hints

- All three share OVER (ORDER BY score DESC).
- With scores 100, 95, 95, 90: rank gives 1,2,2,4.
- dense_rank gives 1,2,2,3 for the same data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


