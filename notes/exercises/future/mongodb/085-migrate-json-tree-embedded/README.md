
# 085 — The Whole Tree in One Document

## Concept

Alternative tree model: embed a folder's whole subtree as nested subdocuments in one root document — great reads, sharp limits.

## Task

Try the opposite modeling choice: store each root folder as a single document with its subtree embedded as nested children arrays. Insert a nested JSON export this way, fetch a whole tree in one read, then list two operations that just became painful compared with the parentId model.

## Starter

```javascript
// nested JSON export: folders contain children: []
// TODO: insert it (lightly cleaned) as one document per root folder
// TODO: fetch one root and count its nested links in code
```

## Hints

- Embedding wins when the tree is small and always read whole; the 16MB document limit is the hard ceiling.
- Updating one deep link means rewriting the containing document — use arrayFilters or pull the path in code.
- Model the same admindash tree both ways (83/84 references vs embedded here) to feel the trade.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


