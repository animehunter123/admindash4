
# 014 — A Loudspeaker With a Guest List

## Concept

Generic event maps: Emitter<Events> with keyof-typed emit and on.

## Task

Build class Emitter<Events> where on<K extends keyof Events>(event: K, fn: (payload: Events[K]) => void) and emit agree on payloads, then declare events for save (a node) and delete (an id) and watch wrong payloads get rejected.

## Starter

```typescript
type AppEvents = { save: { id: string }; delete: string };
// TODO: class Emitter<Events> with on/emit
```

## Hints

- Index Events by K for the payload type: Events[K].
- Store handlers in a Map or a Record keyed by event name.
- emit should require the payload argument — no optional cheating.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


