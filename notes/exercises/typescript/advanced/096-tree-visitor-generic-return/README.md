
# 096 — Walking the Tree, Returning Anything

## Concept

A generic visitor (visit<T>(node, handlers): T) lets each traversal compute a different result type through the same recursive walk.

## Task

Implement visit<T> with per-kind handler functions returning T and a folder combiner, then use it twice: once for an HTML string rendering and once for a flat list of all links with their folder paths.

## Starter

```typescript
type Visitors<T> = {
  link: (n: Extract<TreeNode, { kind: 'link' }>, path: string[]) => T;
  folder: (n: Extract<TreeNode, { kind: 'folder' }>, childResults: T[], path: string[]) => T;
  header: (n: Extract<TreeNode, { kind: 'header' }>, path: string[]) => T;
};
```

## Hints

- The folder handler receives already-visited child results — post-order traversal.
- Two uses with different T prove the generic earns its keep.
- Path accumulates folder titles as you descend; pass a fresh array per level.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


