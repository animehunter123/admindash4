
# 074 — Generic DOM Helper

## Concept

A generic helper function can wrap querySelector so callers get typed elements back.

## Task

Tired of repeating generics at every call site? Write a small helper that takes a selector string and returns the element with the caller's chosen type, then use it for a button and an input.

## Starter

```typescript
// TODO: write a generic select helper wrapping querySelector
function select(selector: string) {
  return document.querySelector(selector);
}
let btn = select('#save');
```

## Hints

- The helper's type parameter represents the element type the caller expects.
- Pass that parameter straight into querySelector's generic slot.
- The return type is the element type or null — keep the null.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


