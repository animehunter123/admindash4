
# 092 — Mini-Project: Tree Explorer API

## Concept

Mini-project: tree explorer API — functions for subtree, breadcrumb and subtree counts via $graphLookup.

## Task

Package the tree queries as a small API: subtree(id) returns a folder's descendants with depths, breadcrumb(id) returns the root-first path string, and subtreeLinkCount(id) counts bookmarks in the whole subtree. Seed a three-level tree and demonstrate all three functions against it.

## Starter

```javascript
// TODO: async function subtree(id), breadcrumb(id), subtreeLinkCount(id)
// TODO: exercise each against a 3-level seeded tree
```

## Hints

- Exercises 52–54 are the three pipelines; wrap each in a function taking a folder id.
- Subtree link counts: $graphLookup folders, then $lookup or a second pass counting bookmarks per folder in the set.
- Return plain JSON shapes a frontend could render directly (nested or flat-with-depth — pick and justify).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


