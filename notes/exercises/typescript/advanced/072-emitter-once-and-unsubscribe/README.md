
# 072 — Listen Once, Leave Cleanly

## Concept

on() returning an unsubscribe function and a once() variant are lifecycle features whose types mirror on()'s per-event payload typing.

## Task

Extend your Emitter with once<K> (auto-removes after first call) and make on() return () => void for unsubscribing; demonstrate a listener that hears exactly one of two emits in a runnable script.

## Starter

```typescript
// Extend Emitter<Events> from the previous exercise:
// on(...): () => void
// once<K extends keyof Events>(name: K, fn: Handler<Events[K]>): void
```

## Hints

- once can wrap on with a self-unsubscribing closure — no new storage needed.
- Removing during iteration is a classic bug: iterate over a snapshot copy.
- The unsubscribe return type is part of the API contract; type it explicitly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


