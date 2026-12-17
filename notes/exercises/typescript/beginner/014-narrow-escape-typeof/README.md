
# 014 — Narrow Escape: typeof

## Concept

Type narrowing with a typeof type guard inside a conditional.

## Task

A post office receives either a string postcode or a numeric zone. Write a function that takes string | number, uses typeof to branch, and returns a formatted label appropriate to each case.

## Starter

```typescript
function labelParcel(code: string | number): string {
  // TODO: branch with typeof and format each case
  return '';
}
```

## Hints

- Inside the typeof branch, TypeScript knows the narrower type.
- typeof code === 'string' is the guard to reach for.
- Each branch can safely use methods belonging only to that type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


