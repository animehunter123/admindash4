
# 037 — Strict Mode Detective

## Concept

The strict flag in tsconfig enables checks such as strictNullChecks and noImplicitAny.

## Task

A tiny project compiles loosely and hides bugs. In your head (or a scratch project) enable strict mode conceptually: find the three starter lines that strict checking would flag — an implicit any, a possible null, and an uninitialized variable — and annotate or guard each one.

## Starter

```typescript
function shout(word) { return word.toUpperCase(); }
let maybe: string | null = null;
let len = maybe.length;
// TODO: fix all three lines so strict mode is happy
```

## Hints

- strict is an umbrella flag that turns on a family of checks.
- noImplicitAny complains about the unannotated parameter.
- strictNullChecks insists the null case is handled before .length is read.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


