
# 083 — An EventTarget Pub/Sub Bus

## Concept

Any EventTarget (not just DOM nodes) can dispatch and listen, making a decoupled in-app event bus.

## Task

Build a tiny bus class extending EventTarget with emit(type, detail) and on(type, handler) helpers (on returns an unsubscribe function). Wire two independent modules — a logger and a counter — through the bus only, then unsubscribe the logger and prove the counter still works.

## Starter

```javascript
class Bus extends EventTarget {
  // TODO: emit(type, detail) using CustomEvent
  // TODO: on(type, handler) returning an unsubscribe closure
}
// TODO: two subscribers, emit twice, unsubscribe one, emit again
```

## Hints

- removeEventListener needs the identical function reference — keep it in the closure your on() returns.
- CustomEvent works on any EventTarget, not only elements.
- Handlers receive the event; pass detail through so handlers never import the emitter.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


