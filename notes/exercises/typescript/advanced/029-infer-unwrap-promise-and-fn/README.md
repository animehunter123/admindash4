
# 029 — infer: Pickpocketing Types

## Concept

infer extracts inner types from Promise<T>, (args) => R and [first, ...rest] positions inside conditional types.

## Task

Hand-write MyAwaited<T>, MyReturn<F> and First<Tuple> using only conditional types and infer (no built-in Awaited/ReturnType), each validated by two type-level assignments.

## Starter

```typescript
type MyAwaited<T> = T extends Promise<infer U> ? MyAwaited<U> : T;
type MyReturn<F> = /* TODO */
type First<Tuple> = /* TODO */
```

## Hints

- MyAwaited recurses because a Promise can wrap a Promise.
- Functions match the pattern (...args: any[]) => infer R.
- Tuples match [infer H, ...unknown[]] — rest syntax works at type level too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


