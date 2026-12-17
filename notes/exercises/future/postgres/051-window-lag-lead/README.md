
# 051 — Yesterday's Weather, Tomorrow's Too

## Concept

lag()/lead() read a value from the previous/next row in the window without a self-join.

## Task

From daily temperature readings, show each day alongside yesterday's temperature and the day-over-day change, handling the first day's missing yesterday gracefully.

## Starter

```sql
-- readings(day date, temp numeric)
-- TODO: lag(temp) OVER (ORDER BY day) and the difference
SELECT * FROM readings;
```

## Hints

- lag(temp) OVER (ORDER BY day) is the whole trick.
- The first row's lag is NULL; COALESCE it or leave it honest.
- lead() is the mirror image for tomorrow.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


