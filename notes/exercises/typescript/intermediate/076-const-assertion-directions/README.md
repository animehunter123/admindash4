
# 076 — Directions, set in Stone

## Concept

as const assertions producing readonly literal tuple and object types.

## Task

Declare const TREES = ['bookmarks', 'admin'] as const, derive type TreeName from it, and write isTreeName(s: string) narrowing to it — one frozen list powering both the runtime check and the type.

## Starter

```typescript
// TODO: const TREES = [...] as const; type TreeName = typeof TREES[number];
// TODO: isTreeName(s: string): s is TreeName
```

## Hints

- as const makes the array readonly and its elements literal types.
- typeof TREES[number] indexes the tuple by all positions at once.
- Inside the guard, TREES.includes needs a cast or a typed parameter — investigate why.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


