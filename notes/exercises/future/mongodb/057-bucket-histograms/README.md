
# 057 — Buckets of Visits

## Concept

$bucket groups documents into fixed numeric ranges; $bucketAuto lets Mongo choose the boundaries.

## Task

The stats page wants a histogram of bookmark visit counts. Produce one with $bucket using hand-picked boundaries (plus a default bucket for the over-100 superstars), then one with $bucketAuto into four buckets, and note how the boundaries differ.

## Starter

```javascript
// bookmarks: { title, visitCount }
// TODO: $bucket visits into [0, 10, 50, 100] with a default bucket
// TODO: $bucketAuto the same field into 4 buckets; compare
```

## Hints

- $bucket needs boundaries and a default bucket for out-of-range values.
- $bucketAuto takes groupBy and buckets: N and balances document counts.
- Output per bucket with an output accumulator, not just the count.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


