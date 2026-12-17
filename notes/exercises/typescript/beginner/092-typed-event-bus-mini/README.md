
# 092 — Mini-Project: Typed Listener List

## Concept

Arrays of typed callback functions model a tiny event listener registry.

## Task

A notice board lets functions subscribe to string announcements. Type the listener as a function taking a string and returning void, keep an array of them, and write subscribe and announce functions.

## Starter

```typescript
// TODO: define the Listener type and the registry
let listeners = [];
// TODO: write subscribe(fn) and announce(message)
```

## Hints

- void is the honest return type for fire-and-forget listeners.
- announce loops the array and calls each listener with the message.
- The array's element type is the Listener function type itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


