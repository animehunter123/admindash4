
# 094 — Price Formatter, Two Ways

## Concept

A union parameter with narrowing can serve two input shapes in one function.

## Task

A price arrives either as a number of pounds or as a ready string. Write one formatPrice function accepting the union that returns a display string for both, narrowing with typeof.

## Starter

```typescript
// TODO: write formatPrice(price: number | string): string
let fromNumber;
let fromString;
```

## Hints

- The number branch needs formatting; the string branch can pass through or be tidied.
- toFixed(2) belongs only to the number branch — narrowing makes it legal.
- One honest union beats two loosely typed functions here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


