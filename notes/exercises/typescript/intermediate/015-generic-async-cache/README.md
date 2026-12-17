
# 015 — The Cache That Forgets Politely

## Concept

Generic async caching with Promise<T> stored per string key.

## Task

Write class AsyncCache<T> with get(key, loader: () => Promise<T>): Promise<T> for search-index payloads, so a second get for the same key reuses the in-flight promise instead of refetching like a goldfish.

## Starter

```typescript
// TODO: class AsyncCache<T> backed by Map<string, Promise<T>>
const cache = new AsyncCache<{ total: number }>();
```

## Hints

- Store the promise itself, not the resolved value, to dedupe concurrent calls.
- The loader's return type must match the class's T.
- Decide what happens on rejection — at minimum, do not cache a rejected promise forever.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


