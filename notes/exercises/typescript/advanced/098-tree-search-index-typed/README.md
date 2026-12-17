
# 098 — An Index Over the Tree

## Concept

A search index is a Map<id, { node, path, haystack }> built once from the tree, making lookups and ranked substring search O(index) instead of O(tree).

## Task

Build buildIndex(root): Map<number, IndexEntry> flattening the tree with breadcrumb paths and a lowercase haystack of title+tags+url, then searchIndex(index, query) returning entries whose haystack contains every query word.

## Starter

```typescript
type IndexEntry = { node: TreeNode; path: string[]; haystack: string };
function buildIndex(root: TreeNode): Map<number, IndexEntry> { /* TODO */ }
function searchIndex(idx: Map<number, IndexEntry>, q: string): IndexEntry[] { /* TODO */ }
```

## Hints

- Reuse the visitor or a simple recursive walk to fill the Map.
- Multi-word AND: split q on whitespace and require every word in the haystack.
- Headers index by title only; links add url and tags — a per-kind haystack build.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


