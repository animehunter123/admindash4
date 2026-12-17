
# 026 — keyof: Asking an Object for Its Keys

## Concept

T extends keyof O constrains a generic to actual keys of an object type, making get(obj, key) fully type-safe.

## Task

Write getProp<O, K extends keyof O>(obj: O, key: K): O[K] and pluck<O, K extends keyof O>(rows: O[], key: K): O[K][], then show a call with a misspelled key failing to compile in a // @ts-expect-error comment.

## Starter

```typescript
function getProp<O, K extends keyof O>(obj: O, key: K): O[K] { /* TODO */ }
interface Node { id: number; title: string; url: string }
```

## Hints

- The return type is an indexed access type O[K], not O or any.
- @ts-expect-error proves the bad call errors — if it stops erroring, the comment itself errors.
- pluck is getProp mapped over an array; reuse, don't duplicate logic.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


