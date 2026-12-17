
# 052 — Array Methods, Typed

## Concept

map and filter infer their callback types from the array's element type.

## Task

A fruit stall has prices including tax to compute. Given a typed number array, use map to produce a string array of formatted prices and filter to keep only prices over a threshold, letting inference type the callbacks.

## Starter

```typescript
let prices: number[] = [1.2, 4.5, 0.8, 9.0];
// TODO: map to formatted strings
// TODO: filter to prices over 2
```

## Hints

- The callback parameter type is inferred — no annotation needed inside map.
- map's return array type follows from what your callback returns.
- filter keeps the same element type; it never changes it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


