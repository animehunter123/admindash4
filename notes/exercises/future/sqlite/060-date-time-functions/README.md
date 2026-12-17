
# 060 — Dates, Windows and Buckets

## Concept

SQLite date functions: date(), datetime(), julianday(), strftime() and date modifiers like '-7 days'.

## Task

Your bookmarks table has ISO timestamps and three questions to answer: what was added in the last 7 days, how many bookmarks were added per month, and how many whole days old the oldest bookmark is. Answer all three with date functions and modifiers.

## Starter

```sql
-- bookmarks(title, created_at)
-- TODO: bookmarks from the last 7 days
-- TODO: strftime('%Y-%m', created_at) month buckets with COUNT(*)
```

## Hints

- Store dates as ISO TEXT ('YYYY-MM-DD') so string order equals date order.
- date('now', '-7 days') is how relative windows are written.
- julianday differences give you fractional days between two timestamps.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


