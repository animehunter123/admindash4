
# 067 — Query Strings Without Tears

## Concept

URLSearchParams construction and typed parameter objects.

## Task

Write boardUrl(opts: { q?: string; page?: number; pinned?: boolean }): string building '/panels/board?...' via URLSearchParams, skipping undefined options — no manual ampersand juggling at the carnival today.

## Starter

```typescript
// TODO: boardUrl(opts) — set only defined fields
// return path + (params ? '?' + params : '')
```

## Hints

- URLSearchParams encodes values for you; hand-concatenation double-encodes or not at all.
- Numbers and booleans need String() before set — params are strings all the way down.
- An empty params object should return the bare path, not a trailing '?'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


