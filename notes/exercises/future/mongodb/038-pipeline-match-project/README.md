
# 038 — Aggregation, Act One: $match and $project

## Concept

aggregate() runs a pipeline of stages; $match filters like find, $project reshapes fields like a projection — in sequence.

## Task

Open the aggregation theater: a pipeline that $matches bookmarks in the Bookmarks tree, then $projects title, url and a computed tagCount (the $size of tags). Print the reshaped documents and compare with what find + projection could not do.

## Starter

```javascript
// TODO: aggregate([{ $match: { tree: 'Bookmarks' } },
//   { $project: { title: 1, url: 1, tagCount: { $size: '$tags' } } }])
```

## Hints

- Field references inside expressions are strings starting with $: '$tags'.
- $project can compute new fields — that is its edge over find projections.
- Stages run in array order; each stage's output is the next stage's input collection.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


