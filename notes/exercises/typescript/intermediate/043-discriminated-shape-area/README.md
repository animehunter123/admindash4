
# 043 — Shapes That Confess Their Kind

## Concept

Discriminated unions with a literal kind discriminant and switch narrowing.

## Task

Model Shape as circle/square variants discriminated by kind, and write area(s: Shape) with a switch that accesses radius only for circles and side only for squares — no casts, the kind tag does the talking.

## Starter

```typescript
type Shape = { kind: 'circle'; radius: number } | { kind: 'square'; side: number };
// TODO: area(s: Shape): number
```

## Hints

- Each variant's kind must be a literal type, not plain string.
- Inside a case, the parameter narrows to that variant automatically.
- Math.PI is your friend; the compiler is your other friend.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


