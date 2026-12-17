
# 072 — Chains, Guards, and Honesty

## Concept

Optional chaining (?.) and nullish coalescing (??) with precise result types.

## Task

Write firstTagTitle(node: Node | null): string returning the first child's title or 'untitled' using ?. and ??, then rewrite it with an explicit guard and compare which type each version proves to a picky reviewer (you).

## Starter

```typescript
type Node = { title: string; children?: Node[] };
// TODO: firstTagTitle(node: Node | null): string, twice (chain version, guard version)
```

## Hints

- ?. short-circuits the whole chain to undefined, not just one hop.
- ?? only falls back on null/undefined — an empty string title survives it, unlike ||.
- Indexing children?.[0] combines optional chaining with element access.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


