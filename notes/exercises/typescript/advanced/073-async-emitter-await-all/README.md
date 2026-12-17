
# 073 — Emitting to Async Listeners

## Concept

When handlers return promises, emit can collect and await them, surfacing failures as an AggregateError or first rejection.

## Task

Write AsyncEmitter<Events> whose handlers may return void | Promise<void>, whose emit returns Promise<void> resolving after all handlers settle, and which reports handler failures without silencing the successful ones.

## Starter

```typescript
type AsyncHandler<T> = (payload: T) => void | Promise<void>;
// TODO: class AsyncEmitter with emit using Promise.allSettled
```

## Hints

- Promise.allSettled never rejects — inspect results to find failures afterwards.
- Decide and document: throw an AggregateError or return the errors; pick one and type it.
- Sync handlers fit the union return type without special-casing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


