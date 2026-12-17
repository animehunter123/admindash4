
# 055 — typeof Type Query

## Concept

typeof in a type position captures the type of an existing value.

## Task

A default settings object already exists and nobody wants to retype its shape. Derive a Settings type from the object using a type query, then declare a second settings value with that type.

## Starter

```typescript
const defaults = { theme: 'light', fontSize: 14, sounds: true };
// TODO: derive the Settings type from defaults
let custom;
```

## Hints

- In type position, typeof refers to types, not the runtime operator's result.
- The derived type mirrors the object's inferred property types.
- Widening can surprise you: 'light' infers as string unless you guard it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


