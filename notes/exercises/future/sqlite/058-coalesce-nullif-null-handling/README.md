
# 058 — COALESCE and the Vanishing NULLs

## Concept

COALESCE returns the first non-NULL argument; NULLIF(a, b) returns NULL when a equals b.

## Task

Bookmark subtitles and ratings are full of NULLs and placeholder zeros, and the UI keeps printing the word 'None'. Clean the display query up: show a fallback text for missing subtitles with COALESCE, and compute an average rating that treats 0 as 'not rated' using NULLIF.

## Starter

```sql
-- bookmarks(title, subtitle, rating) — subtitle and rating often NULL
-- TODO: display title with subtitle-or-'no subtitle' via COALESCE
-- TODO: average rating treating 0 as missing via NULLIF
```

## Hints

- COALESCE(a, b, 'fallback') walks left to right.
- NULLIF is the trick for turning '' or 0 sentinels into real NULLs during cleanup.
- Division by NULLIF(divisor, 0) avoids divide-by-zero errors elegantly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


