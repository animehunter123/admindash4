
# 092 — The Tag Editor Component

## Concept

Renaming a tag is an operation over derived data: collect distinct tags from all nodes, edit centrally, apply back across the tree immutably.

## Task

Build a Tag Editor listing every distinct tag in the bookmark data with its usage count: renaming a tag updates it on every node, deleting removes it everywhere, and both operations rebuild the tree immutably via a recursive map.

## Starter

```jsx
function collectTags(nodes) { /* TODO: walk tree, count per tag */ }
function renameTagInTree(nodes, oldName, newName) { /* TODO: recursive immutable map */ }
// TODO: editor UI listing tags with rename/delete controls
```

## Hints

- collectTags is a tree walk accumulating into a Map/object.
- The recursive rename maps nodes and their children, spreading only changed nodes.
- Counts are derived from the current tree each render.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


