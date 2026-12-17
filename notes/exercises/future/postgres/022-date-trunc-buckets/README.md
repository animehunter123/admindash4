
# 022 — Bucketing Signups by Month

## Concept

date_trunc('month', ts) floors a timestamp to the start of its bucket for grouping time series.

## Task

A newsletter table has one row per signup: produce a monthly signup chart (month, count) with no gaps in months that had zero signups, using a generated month series.

## Starter

```sql
-- signups(email text, signed_up timestamptz)
-- TODO: monthly counts, filling empty months with 0
SELECT signed_up FROM signups;
```

## Hints

- GROUP BY date_trunc('month', signed_up).
- generate_series can mint the month spine to LEFT JOIN against.
- Trunc the series values the same way so the join keys match.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


