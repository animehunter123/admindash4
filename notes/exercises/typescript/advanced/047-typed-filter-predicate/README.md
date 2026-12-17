
# 047 — filter() That Actually Narrows

## Concept

Passing a type-guard predicate to Array.filter narrows the result array's element type; a plain boolean predicate does not.

## Task

Given (Node | undefined)[], produce a Node[] two ways — a plain predicate (observe the disappointing type) and a guard predicate (observe Node[]) — then write a reusable defined<T>(arr) helper using the guard form.

## Starter

```typescript
declare const mixed: (Node | undefined)[];
const a = mixed.filter(x => x !== undefined); // what type is a?
// TODO: guard version + defined<T> helper
```

## Hints

- The guard signature is (x: Node | undefined) => x is Node.
- defined<T>(arr: readonly (T | undefined)[]): T[] packages the pattern.
- filter's overloads include a guard-aware one — that is what you are triggering.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


