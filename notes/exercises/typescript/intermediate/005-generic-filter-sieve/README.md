
# 005 — The Very Picky Sieve

## Concept

Generic array functions preserving element type through filter-style APIs.

## Task

Write pickDefined<T>(items: (T | undefined)[]): T[] for cleaning up a bookmarks list with holes in it, so the result is a tight array of real items with no undefined left to haunt later code.

## Starter

```typescript
const maybe: (string | undefined)[] = ['docs', undefined, 'admin'];
// TODO: pickDefined<T>(items) -> T[]
```

## Hints

- The input element type and output element type differ by exactly one union member.
- A plain .filter with a boolean callback will not narrow the type by itself.
- Consider what predicate signature tells the compiler the undefineds are gone.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


