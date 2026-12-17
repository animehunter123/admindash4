
# 061 — When '10' Sorts Before '9'

## Concept

CAST(x AS type) converts storage class explicitly; comparing across types without it follows affinity rules that surprise.

## Task

Scores imported as TEXT sort as '10' before '9', because lexicographic order has no mercy. Show the wrong ordering, fix it with CAST in ORDER BY, and document in a comment what CAST does to a value like '12abc' so future-you is not surprised.

## Starter

```sql
-- scores(label, points TEXT) — points arrived as strings
SELECT label, points FROM scores ORDER BY points; -- wrong order!
-- TODO: ORDER BY CAST(points AS INTEGER)
```

## Hints

- '10' > '9' is true as TEXT but false as numbers — CAST both sides to INTEGER to compare numerically.
- CAST('12abc' AS INTEGER) gives 12, not an error — SQLite is forgiving to a fault.
- typeof() after the CAST verifies what you actually got.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


