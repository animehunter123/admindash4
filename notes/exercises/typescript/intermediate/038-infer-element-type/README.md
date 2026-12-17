
# 038 — Fishing the Element Out

## Concept

The infer keyword inside conditional types extracting array element types.

## Task

Write ElementOf<T> = T extends (infer U)[] ? U : never and use it to get the node type out of a Node[] tree-children type without importing or redeclaring anything.

## Starter

```typescript
type Children = { id: string; title: string }[];
// TODO: ElementOf<T> with infer, and type OneNode = ElementOf<Children>
```

## Hints

- infer declares a new type variable inside the pattern being matched.
- The false branch never is conventional for 'does not apply'.
- This is how Awaited and ReturnType-style tricks are built by hand.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


