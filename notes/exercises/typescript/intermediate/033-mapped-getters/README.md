
# 033 — Getters for Everything

## Concept

Mapped types generating get<Key> method signatures with remapped keys.

## Task

Write Getters<T> that turns { title: string; count: number } into { getTitle(): string; getCount(): number } for a read-only view model, capitalizing each key in the remapped method name.

## Starter

```typescript
type Model = { title: string; count: number };
// TODO: Getters<T> with `get${Capitalize<string & K>}`
```

## Hints

- Capitalize is a built-in intrinsic string manipulation type.
- The value side is a function type returning T[K].
- Remapping works on method names exactly as on property names.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


