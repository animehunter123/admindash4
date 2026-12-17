
# 011 — Plucking One Column

## Concept

Combining keyof, indexed access, and map over a generic array.

## Task

Write pluck<T, K extends keyof T>(rows: T[], key: K): T[K][] and use it to pull every title out of board posts and every count out of a stats table — one helper, many columns.

## Starter

```typescript
const posts = [{ title: 'Hi', pinned: true }, { title: 'Yo', pinned: false }];
// TODO: pluck(rows, key)
```

## Hints

- This is getProp's bigger sibling: same constraint, plus .map.
- The return is an array of the indexed access type, T[K][].
- Call it with 'pinned' too and confirm the element type changes to boolean.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


