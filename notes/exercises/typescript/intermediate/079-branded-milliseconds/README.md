
# 079 — Milliseconds, Not Seconds, Officer

## Concept

Branded number types for units.

## Task

Brand Milliseconds and Seconds as numbers, write delay(ms: Milliseconds) and toMs(s: Seconds): Milliseconds, then feel the compiler prevent the classic factor-of-1000 nap that lasts 1000 times too long.

## Starter

```typescript
// TODO: type Milliseconds = number & { readonly __unit: 'ms' }, Seconds likewise
// TODO: toMs(s: Seconds): Milliseconds, delay(ms: Milliseconds)
```

## Hints

- The conversion function is the only place the factor 1000 should appear.
- Arithmetic on branded numbers returns plain number — plan where re-branding happens.
- A raw 5000 passed to delay should fail; toMs(5) passed should succeed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


