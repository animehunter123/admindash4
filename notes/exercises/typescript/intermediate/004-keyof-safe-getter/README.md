
# 004 — Picking Locks With keyof

## Concept

keyof constraints: getProp<T, K extends keyof T>(obj: T, key: K): T[K].

## Task

Build a getProp helper for site config so getProp(cfg, 'theme') returns the theme type, while getProp(cfg, 'them') (typo included) is a compile error the compiler catches before your users do.

## Starter

```typescript
const cfg = { theme: 'dark', pageSize: 20, autosort: true };
// TODO: getProp(obj, key) with K extends keyof typeof obj
```

## Hints

- The return type is an indexed access: T[K].
- keyof typeof cfg is the union of its literal key names.
- The constraint belongs on K, not on T.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


