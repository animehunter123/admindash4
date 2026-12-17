
# 064 — queueMicrotask Update Batcher

## Concept

queueMicrotask schedules work after the current task but before rendering, enabling cheap batching.

## Task

Build a render batcher for a fake UI counter: many synchronous increment() calls should schedule only ONE flush via queueMicrotask that writes the final value to the page. Prove batching by logging how many flushes happen for 100 increments.

## Starter

```javascript
let value = 0, flushes = 0, scheduled = false;
function increment() {
  value++;
  // TODO: schedule one microtask flush if not already scheduled
}
// TODO: call increment 100 times, then check flushes in a later microtask
```

## Hints

- A boolean flag flipped inside the flush prevents scheduling duplicates.
- queueMicrotask callbacks run before setTimeout(0) — verify your check runs after the flush.
- This is the same trick frameworks use to batch state updates before a render.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


