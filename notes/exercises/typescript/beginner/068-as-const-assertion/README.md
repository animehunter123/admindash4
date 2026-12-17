
# 068 — As Const: Frozen Literals

## Concept

A const assertion freezes an object or array's inferred types to their literal forms.

## Task

A palette array of color names keeps widening to string. Declare it with a const assertion so its element type becomes a union of the exact literals, and derive a Colour type from it.

## Starter

```typescript
let palette = ['red', 'teal', 'gold'];
// TODO: add a const assertion and derive Colour from palette
type Colour = string;
```

## Hints

- The assertion goes after the value, where as normally goes.
- A const assertion also makes the array readonly.
- typeof on the palette's element access gives you the literal union.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


