
# 073 — Trust Me, It Is Assigned (Proven)

## Concept

Definite assignment and narrowing via initialization functions.

## Task

Model a lazily-created search index: a module-level let index: SearchIndex | undefined, an ensureIndex() that builds it if missing, and a lookup() that uses the ensured value without sprinkling assertions through every call site.

## Starter

```typescript
type SearchIndex = { entries: string[] };
let index: SearchIndex | undefined;
// TODO: ensureIndex(): SearchIndex and lookup(q: string): string[]
```

## Hints

- Returning the built value beats mutating and hoping callers notice.
- The check lives in exactly one function; callers receive the narrowed type.
- Compare with the definite-assignment assertion let x!: T — and why the function version ages better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


