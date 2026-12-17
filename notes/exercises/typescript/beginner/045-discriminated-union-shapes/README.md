
# 045 — Discriminated Union: Shapes

## Concept

A shared literal property lets TypeScript discriminate union members automatically.

## Task

Circles have a radius; squares have a side. Model both shapes with a common kind literal property, combine them in a Shape union, and write an area function that narrows on kind.

## Starter

```typescript
interface Circle { kind: 'circle'; radius: number; }
interface Square { kind: 'square'; side: number; }
type Shape = Circle | Square;
// TODO: write area(shape: Shape) narrowing on kind
```

## Hints

- Checking kind in an if or switch narrows the union for you.
- Each branch only exposes that shape's own property.
- The literal kind values must differ between members for discrimination to work.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


