
# 076 — Debounce with Cancel and Flush

## Concept

An advanced debounce returns a wrapped function exposing .cancel() to drop a pending call and .flush() to run it now.

## Task

Upgrade a plain debounce: the wrapper preserves this and arguments, .cancel() discards the pending invocation, and .flush() immediately invokes with the last arguments if one is pending (no-op otherwise). Demonstrate all three behaviors against a fake search logger with timestamps.

## Starter

```javascript
function debounce(fn, wait) {
  // TODO: timer + last args/this; wrapper.cancel and wrapper.flush
}
// TODO: schedule, cancel one, flush another, log what actually ran
```

## Hints

- Store lastArgs and lastThis on every call; flush and the timer both consume them.
- After flush or cancel, clear the stored state so a second flush is a no-op.
- Return fn's result from flush — the timer path cannot, which is an honest API asymmetry to note.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


