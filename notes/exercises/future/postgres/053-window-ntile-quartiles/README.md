
# 053 — Quartiles for the Class

## Concept

ntile(n) splits ordered rows into n near-equal buckets numbered 1..n.

## Task

Split exam results into quartiles by score, label them Q1–Q4, and count how many students land in each quartile.

## Starter

```sql
-- exams(student text, score int)
-- TODO: ntile(4) OVER (ORDER BY score), then GROUP BY quartile
SELECT * FROM exams;
```

## Hints

- ntile(4) OVER (ORDER BY score DESC) puts top scorers in bucket 1.
- Wrap the window query in a CTE to GROUP BY its output.
- Buckets differ in size by at most one row.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


