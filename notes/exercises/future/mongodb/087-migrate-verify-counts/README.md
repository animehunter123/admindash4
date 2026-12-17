
# 087 — Audit the Migration

## Concept

Migration verification in Mongo: counts, distinct checks and aggregation spot-audits against the source JSON.

## Task

Audit the finished migration like you do not trust yourself (you should not): compare total and per-folder counts against the source JSON, list any source URLs missing from Mongo, and any duplicate URLs in Mongo. The migration is done only when every check prints clean.

## Starter

```javascript
// TODO: expected counts from bookmarks.json vs countDocuments()
// TODO: aggregation: bookmarks per folder; compare with source
// TODO: urls in source but missing in target (must be [])
```

## Hints

- countDocuments per collection versus the source file's counts is the first gate.
- An aggregation grouping bookmarks by folderId, compared against per-folder source counts, catches misfiled rows.
- Keep a 'source urls not in target' set difference — in code or with $lookup — that must be empty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


