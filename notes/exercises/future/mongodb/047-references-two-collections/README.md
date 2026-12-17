
# 047 — Design Two: References and Consequences

## Concept

Normalizing into trees + nodes collections with parentId references trades single-fetch reads for flexible, unbounded growth.

## Task

Rebuild the same tree the referenced way: a trees collection and a nodes collection where each node carries treeId and parentId (null at roots) plus a position. Write the loader that fetches a tree's nodes in ONE query and assembles the nested structure in JS. Print the same indented tree as the previous exercise.

## Starter

```javascript
// nodes: { treeId, parentId, kind: 'folder'|'link', title, url?, tags, position }
// TODO: insert the sample tree as flat nodes
// TODO: find({ treeId }).sort({ position: 1 }) then assemble recursively
```

## Hints

- Assembly is a group-by-parentId map plus a recursive walk from the null-parent roots.
- This mirrors the SQL design from the sqlx track — the document database did not repeal tree maths.
- Moving a node between folders is now a one-field update; in the embedded design it was surgery.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


