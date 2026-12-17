
# 032 — Renaming Keys With as

## Concept

Key remapping in mapped types using the as clause.

## Task

Write Prefixed<T> that renames every key of a prefs object to data-prefixed names like data-theme for writing dataset attributes, using template literal types in an as clause — a renaming ceremony for keys.

## Starter

```typescript
type Prefs = { theme: string; autosort: boolean };
// TODO: type Prefixed<T> = { [K in keyof T as `data-${string & K}`]: T[K] }
```

## Hints

- The as clause goes after the in expression, before the colon.
- string & K narrows a key to its string form for the template literal.
- Hover the result: keys should read 'data-theme' and 'data-autosort'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


