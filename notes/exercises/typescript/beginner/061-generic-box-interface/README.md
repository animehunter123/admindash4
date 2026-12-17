
# 061 — A Box for Anything

## Concept

Generic interfaces declare a type parameter used by their properties.

## Task

A gift box holds one item of any kind plus a label. Declare a generic Box interface with a contents property of type T and a label string, then create a box of numbers and a box of strings.

## Starter

```typescript
// TODO: make Box generic
interface Box { contents: number; label: string; }
let numberBox;
let wordBox;
```

## Hints

- The type parameter sits in angle brackets after the interface name.
- Using Box requires supplying the type argument in angle brackets.
- Each Box instance locks in its own T.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


