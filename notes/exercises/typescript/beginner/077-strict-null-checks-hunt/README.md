
# 077 — strictNullChecks Hunt

## Concept

strictNullChecks forces handling of null and undefined wherever a type admits them.

## Task

A nickname display sometimes receives null. Rewrite the starter so every possibly-null value is guarded, using narrowing rather than assertions, until strict null checking would be satisfied.

## Starter

```typescript
function shoutNickname(nickname: string | null) {
  return nickname.toUpperCase();
}
let found: string | undefined = undefined;
// TODO: make both cases safe
```

## Hints

- An early return for the null case narrows the rest of the function.
- Optional chaining returns undefined rather than throwing.
- A default via the nullish coalescing operator is another honest fix.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


