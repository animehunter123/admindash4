
# 052 — Seven-Day Moving Average

## Concept

A window frame (ROWS BETWEEN ... AND ...) controls exactly which rows an OVER aggregate can see.

## Task

Daily visit counts are spiky, so the dashboard wants a 7-day moving average plus each day's percentage of the all-time total. Write one query using two different window frames: a sliding ROWS BETWEEN frame for the average and a whole-partition frame for the share.

## Starter

```sql
-- visits(day, count)
-- TODO: AVG(count) OVER (ORDER BY day ROWS BETWEEN ... ) AS avg7
-- TODO: also compute each day's share of the all-time total
```

## Hints

- ROWS BETWEEN 6 PRECEDING AND CURRENT ROW is a 7-day moving window ending today.
- UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING sees the whole partition — handy for share-of-total.
- ROWS counts physical rows; RANGE groups by value distance — know which one you wrote.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


