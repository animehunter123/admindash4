
# 022 — What Did That Function Give Back?

## Concept

The ReturnType<F> utility type deriving a type from a function.

## Task

Given a seedData() function building default admindash4 data, define SeedData = ReturnType<typeof seedData> and type a backup-restore function with it, so if the seed shape changes your types follow automatically.

## Starter

```typescript
function seedData() { return { tree: [] as string[], version: 12 }; }
// TODO: SeedData and restore(data: SeedData)
```

## Hints

- typeof on a function value gives its function type; ReturnType unwraps the result.
- You never wrote the shape twice — that is the entire point.
- ReturnType of a non-function type is never; try it and see.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


