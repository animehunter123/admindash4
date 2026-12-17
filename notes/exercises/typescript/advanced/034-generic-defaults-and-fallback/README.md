
# 034 — Generics With a Sensible Default

## Concept

A generic parameter can declare a default (T = string) used when inference has nothing to work from.

## Task

Write createRegistry<T = string>() returning register/get functions over Map<string, T>, use one registry with an inferred Node type from its first registration and one relying on the string default.

## Starter

```typescript
function createRegistry<T = string>() {
  const map = new Map<string, T>();
  // TODO: register(key, value), get(key)
}
```

## Hints

- Inference from register() arguments can still override the default.
- get should return T | undefined — Map never promises a hit.
- Show both registries side by side so the default's effect is visible.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


