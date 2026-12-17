
# 091 — Capstone: Link Tree Node

## Concept

A recursive interface models a tree of links and folders.

## Task

A link tree node is either a link with a URL or a folder with child nodes. Model it with two interfaces and a union, build a small tree, and write a function counting all links at any depth.

## Starter

```typescript
// TODO: define LinkNode, FolderNode, and the Node union
// TODO: write countLinks(node): number
let tree;
```

## Hints

- A folder's children are an array of the union type — recursion through the union.
- Narrow on a kind literal to decide whether to count or recurse.
- The recursive call runs once per child and the results are summed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


