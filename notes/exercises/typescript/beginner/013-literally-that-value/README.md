
# 013 — Literally That Value

## Concept

Literal types restrict a variable to exact values.

## Task

A dice roller for a board game only ever shows faces one to six, but start simpler: declare a variable whose type is the exact string literal 'north', then try the other compass points and watch which are allowed.

## Starter

```typescript
// TODO: annotate heading with a literal type
let heading = 'north';
heading = 'north';
// heading = 'south'; // should this be allowed?
```

## Hints

- A literal type is the value itself written in the type position.
- A const declaration already infers a literal type for primitives.
- Literal types become powerful inside unions — keep that in mind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


