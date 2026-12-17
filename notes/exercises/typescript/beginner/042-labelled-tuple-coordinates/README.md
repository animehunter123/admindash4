
# 042 — Labeled Tuple Coordinates

## Concept

Tuple labels improve readability without changing the tuple's structure.

## Task

A treasure map stores a point as longitude and latitude. Declare a labeled tuple type for the point, create the buried-treasure location, and destructure it into two named constants.

## Starter

```typescript
// TODO: declare Point as a labelled tuple of two numbers
type Point = [number, number];
let treasure: Point = [-0.12, 51.5];
// TODO: destructure treasure
```

## Hints

- Labels go before each element type, followed by a colon — like property names.
- Destructuring a tuple follows array destructuring syntax.
- Labels are documentation; the positions still rule.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


