
# 063 — fetchJson, the Typed Butler

## Concept

Generic fetch wrappers: async function fetchJson<T>(url: string): Promise<T>.

## Task

Write fetchJson<T>(url) that fetches, checks response.ok, and returns await response.json() as T, then load the search index as fetchJson<SearchIndex>('/api/search-index') — the butler brings exactly the type you ordered (trust, but verify elsewhere).

## Starter

```typescript
type SearchIndex = { entries: { title: string; url: string }[] };
// TODO: async fetchJson<T>(url: string): Promise<T>
```

## Hints

- response.json() returns Promise<any> — the cast to T happens once, inside your wrapper.
- Throw on !response.ok with the status in the message; callers cannot use a 404 body as data.
- The generic is chosen by the caller, so the wrapper itself validates nothing about shape.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


