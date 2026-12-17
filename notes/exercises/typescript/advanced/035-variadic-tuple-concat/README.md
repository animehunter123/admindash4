
# 035 — Tuples That Glue Themselves

## Concept

Variadic tuple types [...A, ...B] type concat and zip operations with exact per-position element types.

## Task

Type concat<A extends unknown[], B extends unknown[]>(a: A, b: B): [...A, ...B] and head/tail functions using [H, ...Rest] inference, then destructure a concatenated tuple and show each slot's type.

## Starter

```typescript
function concat<A extends readonly unknown[], B extends readonly unknown[]>(a: A, b: B): [...A, ...B] { /* TODO */ }
function tail<T extends readonly unknown[]>(t: T): /* TODO */ { /* TODO */ }
```

## Hints

- The runtime is one spread line; all the work is in the signatures.
- tail's return needs a conditional type to name the rest of the tuple.
- Pass readonly tuples in a test call to see why the readonly constraint matters.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


