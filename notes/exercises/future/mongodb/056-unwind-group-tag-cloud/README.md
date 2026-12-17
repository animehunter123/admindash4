
# 056 — Unwind the Tag Cloud

## Concept

$unwind explodes an array field into one document per element; grouping afterwards rebuilds summaries.

## Task

Build the tag cloud the honest aggregation way: unwind every bookmark's tags array, group by tag counting occurrences, and sort so the most-used tags come first. Then check what happened to bookmarks with empty tag arrays and fix it if they vanished.

## Starter

```javascript
// bookmarks: { title, tags: [] }
// TODO: $unwind '$tags', $group by tag with a count, sort desc
```

## Hints

- $unwind drops documents whose array is empty or missing unless preserveNullAndEmptyArrays is set.
- Unwind tags, $group by tag with $sum: 1, and you have a tag cloud.
- $push in a $group can rebuild an array — unwind/group is a round trip.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


