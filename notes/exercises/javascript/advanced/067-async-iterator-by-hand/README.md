
# 067 — An Async Iterator by Hand

## Concept

An async iterator's next() returns a promise of {value, done} and is consumed by for await...of.

## Task

Build an object with [Symbol.asyncIterator] that emits a countdown from 5, waiting 100ms between values via a promise-wrapped timer. Consume it with for await...of, then consume it again with manual .next() calls to see the protocol directly.

## Starter

```javascript
const countdown = {
  // TODO: [Symbol.asyncIterator]() returning { next() -> Promise<{value, done}> }
};
// TODO: for await (const n of countdown) { log n }
// TODO: manual iterator .next() loop
```

## Hints

- The delay belongs inside next(): return a promise that resolves to the result object.
- for await also works on sync iterables — but here every step is genuinely async.
- Keep the remaining count in the iterator's closure so two consumers don't interfere.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


