
# 071 — An Event Emitter That Knows Its Events

## Concept

An event-map generic (Emitter<Events>) types on/emit per event name: Events[K] is the payload type for event K.

## Task

Implement class Emitter<Events extends Record<string, unknown>> with on<K extends keyof Events>(name, fn) and emit<K>(name, payload), then instantiate it for app events { 'node-selected': { id: number }, 'nodes-changed': undefined } and emit both correctly.

## Starter

```typescript
type Handler<T> = (payload: T) => void;
class Emitter<Events extends Record<string, unknown>> {
  // TODO: Map<keyof Events, Set<Handler<never>>> storage — mind the variance
}
```

## Hints

- Internally store handlers as Handler<any>-ish and cast at the typed boundary — emitters always have one such seam.
- emit for an undefined-payload event still takes the argument; callers pass undefined explicitly.
- A wrong payload shape at emit must fail compilation — that is your acceptance test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


