
# 087 — Mini-Project: A Tiny Typed Store

## Concept

Mini-project: generic state container with keyof-typed set and subscribe.

## Task

Build Store<S> holding site prefs with get<K extends keyof S>(key): S[K], set<K>(key, value: S[K]), and onChange listeners — Redux's pocket-sized cousin who only does one app and does it typed.

## Starter

```typescript
type Prefs = { theme: string; pageSize: number; autosort: boolean };
// TODO: class Store<S> with get/set/subscribe
```

## Hints

- set's value type must be S[K] for the same K as the key — one generic method, two linked slots.
- Notify listeners after set with the changed key and value.
- Initial state is passed to the constructor as a complete S.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


