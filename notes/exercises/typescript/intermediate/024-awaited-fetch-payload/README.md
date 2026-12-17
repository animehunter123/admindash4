
# 024 — Unwrapping the Promise Onion

## Concept

The Awaited<T> utility type recursively unwrapping promises.

## Task

Define the payload type of a nested fetch helper whose return is Promise<Promise<SearchIndex>> using Awaited, and type a consumer that receives the plain SearchIndex — no Promise wrappers left like onion skins.

## Starter

```typescript
type SearchIndex = { entries: string[] };
declare function loadIndex(): Promise<Promise<SearchIndex>>;
// TODO: IndexPayload via Awaited<ReturnType<typeof loadIndex>>
```

## Hints

- Awaited unwraps recursively, unlike a single Promise<T> pattern match.
- Combine Awaited with ReturnType — utilities compose.
- Awaited on a non-promise type returns the type itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


