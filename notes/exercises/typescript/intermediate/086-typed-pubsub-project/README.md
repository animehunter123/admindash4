
# 086 — Mini-Project: Pub/Sub Post Office

## Concept

Mini-project generalizing the typed Emitter with unsubscribe handles.

## Task

Extend the event emitter idea into PubSub<Events> where subscribe returns an unsubscribe function, publishing to zero subscribers is fine, and unsubscribing twice does not explode — a post office that respects cancellations.

## Starter

```typescript
type Events = { save: { id: string }; delete: string };
// TODO: class PubSub<E> { subscribe<K extends keyof E>(k: K, fn: (p: E[K]) => void): () => void }
```

## Hints

- Store handlers in a Set per event so removal is identity-based.
- The returned closure captures exactly the handler to remove.
- Publish iterates a snapshot if handlers may unsubscribe during delivery.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


