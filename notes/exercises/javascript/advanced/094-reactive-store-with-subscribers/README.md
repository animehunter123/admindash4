
# 094 — A Reactive Store with Subscribers

## Concept

A store holds state, applies updates immutably, and notifies subscribed listeners with the new state.

## Task

Build createStore(initial) with getState, setState(partial or updater function), and subscribe(listener) returning unsubscribe. Wire two fake 'views' (logging renderers) to a counter store, update state several times, unsubscribe one view, and show the state objects are never mutated in place.

## Starter

```javascript
function createStore(initial) {
  // TODO: state in closure; listeners in a Set
  // TODO: setState merges immutably and notifies a snapshot of listeners
}
// TODO: two subscribers, updates, unsubscribe, identity checks
```

## Hints

- Notify over a copy of the listener set so unsubscribing during notification cannot corrupt the loop.
- Accept either a partial object or a function (state) => partial — normalize early.
- Each setState should produce a NEW state object; keep an old reference and assert it is unchanged.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


