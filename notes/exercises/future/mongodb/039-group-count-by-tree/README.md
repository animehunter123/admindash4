
# 039 — $group: Counting by Category

## Concept

$group buckets documents by an _id expression and accumulates per-bucket values with operators like $sum.

## Task

Produce the dashboard's favorite table: how many bookmarks live in each tree. One pipeline, one $group keyed on tree with a $sum: 1 counter, finished with a $sort by count descending.

## Starter

```javascript
// TODO: aggregate([{ $group: { _id: '$tree', count: { $sum: 1 } } }, { $sort: { count: -1 } }])
```

## Hints

- The group's _id is the bucket key — here, the tree name from each document.
- $sum: 1 counts documents; $sum: '$clickCount' would total a field.
- Grouping output order is unspecified until you $sort it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


