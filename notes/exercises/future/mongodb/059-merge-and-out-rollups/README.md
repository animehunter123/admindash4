
# 059 — Rollups That Refresh Themselves

## Concept

$merge writes aggregation results into a collection, updating matching documents or inserting new ones; $out replaces a collection wholesale.

## Task

Precompute the tag cloud into its own collection so the homepage stops aggregating live. Build the pipeline ending in $merge keyed by tag, run it, add more bookmarks, run it again, and prove counts refreshed in place rather than duplicating.

## Starter

```javascript
// TODO: aggregate bookmarks into per-tag counts
// TODO: $merge into tag_stats (on: 'tag', merge matched, insert new)
// TODO: re-run after adding bookmarks; check counts updated, not duplicated
```

## Hints

- $merge's on: field decides which target documents get updated; whenMatched/whenNotMatched control behavior.
- $out is simpler but destructive — it swaps the whole collection.
- A nightly stats rollup (bookmarks → tag_stats) is the canonical $merge job.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


