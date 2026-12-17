
# 037 — An Index That Also Sorts

## Concept

A query whose sort matches an index's field order can read results in order, avoiding an in-memory sort stage.

## Task

Explain the tree listing query (filter by tree, sort by title) before and after adding the compound (tree, title) index, hunting the explain output for the disappearance of the blocking SORT stage. Print the stage trees both times.

## Starter

```javascript
// TODO: explain find({ tree: 'Bookmarks' }).sort({ title: 1 })
// TODO: createIndex({ tree: 1, title: 1 }); explain again
```

## Hints

- A SORT stage in the winning plan is the tell-tale of an in-memory sort.
- Index direction matters: (tree: 1, title: 1) serves sort({title: 1}) for one tree; the reverse sort is also servable by scanning backwards.
- Equality on the prefix field plus sort on the next is the compound index's favorite party trick (ESR: Equality, Sort, Range).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


