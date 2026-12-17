
# 003 — The Menu That Reads Your Mind

## Concept

Type inference flowing from a generic argument into its callback parameter.

## Task

Write forEachNode<T>(nodes: T[], fn: (node: T) => void) and use it over link nodes so the callback parameter is typed automatically — no annotation, no any, just telepathy.

## Starter

```typescript
const nodes = [{ title: 'Home', depth: 0 }, { title: 'Admin', depth: 1 }];
// TODO: forEachNode, then log node.title with an unannotated callback
```

## Hints

- The callback's parameter type should be T, the same T as the array element.
- If you annotate the callback yourself, you have defeated the exercise — delete it.
- Inference works left to right: the array argument fixes T first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


