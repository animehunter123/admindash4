
# 010 — Merging Two Lunchboxes

## Concept

Intersection types from two generic parameters: A & B.

## Task

Write merge<A, B>(a: A, b: B): A & B for layering default prefs under user prefs, and show that the result exposes properties from both sides with their original types intact.

## Starter

```typescript
const defaults = { theme: 'system', pageSize: 20 };
const user = { theme: 'dark' };
// TODO: merge(a, b) -> A & B using spread
```

## Hints

- Spread gives you the runtime merge; the intersection gives you the type.
- Do not type the result as A or B alone — you would lose half the lunchbox.
- Later properties win at runtime; note what that means for overlapping keys.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


