
# 049 — Rest Parameters, Typed

## Concept

Rest parameters collect arguments into a typed array.

## Task

A scorekeeper totals any number of round scores. Write a totalScore function using a rest parameter of numbers, returning their sum, and call it with two, five, and zero scores.

## Starter

```typescript
// TODO: type the rest parameter
function totalScore(...scores): number {
  return scores.reduce((a, b) => a + b, 0);
}
totalScore(10, 20);
totalScore();
```

## Hints

- A rest parameter's type is an array type.
- Inside the function, the rest parameter behaves like any other array.
- Zero arguments is legal — the reduce initial value covers it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


