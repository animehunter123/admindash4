
# 063 — Event Loop Ordering Lab

## Concept

Synchronous code runs first, then all microtasks (promises, queueMicrotask), then one macrotask (timers) per loop turn.

## Task

Write a script mixing console.log, setTimeout(0), Promise.resolve().then, queueMicrotask and an async function, predict the exact output order in a comment BEFORE running it, then run and reconcile every surprise. Repeat with a promise that resolves inside a timer.

## Starter

```javascript
console.log('1 sync');
// TODO: add a 0ms timer, a resolved-promise .then, queueMicrotask,
// TODO: an async function with an await, each logging a labelled line
// PREDICTION (write first!): ...
```

## Hints

- Microtasks drain completely between macrotasks — a microtask queued by a microtask still beats the timer.
- await splits an async function: the part after await is itself a microtask.
- setTimeout(0) is not 'immediate' — it is 'next macrotask at the earliest'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


