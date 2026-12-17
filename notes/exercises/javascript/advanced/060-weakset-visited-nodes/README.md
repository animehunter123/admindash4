
# 060 — WeakSet: Visited Nodes

## Concept

WeakSet tracks object membership weakly, answering has() without preventing garbage collection.

## Task

Write a tree walker that counts unique node objects in a possibly cyclic object graph (nodes reference parents and children). Use a WeakSet of visited nodes so cycles terminate and shared subtrees count once; log the unique count for a graph with a deliberate cycle.

## Starter

```javascript
function countUnique(root) {
  const seen = new WeakSet();
  // TODO: recursive walk over root.children and root.parent links
}
// TODO: build a small cyclic graph and count
```

## Hints

- Check seen.has(node) before recursing; add before descending to survive cycles.
- WeakSet only stores objects — guard against null/primitive children.
- A plain Set would also work here; the Weak part matters when the graph should be collectable later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


