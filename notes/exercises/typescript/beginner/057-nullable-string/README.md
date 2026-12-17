
# 057 — Nullable: String or Null

## Concept

A union with null models a value that may deliberately be absent.

## Task

A middle name is either a string or explicitly null. Declare the variable with the right union, write a function returning its length or zero, and handle the null case without non-null assertions.

## Starter

```typescript
let middleName: string | null = null;
// TODO: write middleNameLength handling both cases
middleName = 'Rose';
```

## Hints

- Strict null checks make null a real type you must handle.
- An if check or optional chaining both narrow away null.
- Avoid the exclamation-mark assertion — handle the case honestly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


