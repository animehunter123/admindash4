
# 052 — Trust No JSON

## Concept

Type guards validating unknown data at a boundary.

## Task

Write isSearchEntry(x: unknown): x is SearchEntry checking an unknown parsed-JSON value field by field, because the search index file was written by a past you who cannot be trusted.

## Starter

```typescript
type SearchEntry = { title: string; url: string; tags: string[] };
// TODO: isSearchEntry(x: unknown) checking typeof and Array.isArray
```

## Hints

- Start with typeof x === 'object' and x !== null before touching properties.
- Cast to Record<string, unknown> internally to inspect fields safely.
- tags needs Array.isArray plus an every-element string check for full honesty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


