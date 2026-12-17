
# 087 — Trampoline for Deep Recursion

## Concept

A trampoline turns tail-recursive steps into a loop of returned thunks, avoiding stack overflow.

## Task

Write sumTo(n) recursively in thunk-returning style plus a trampoline(fn) driver, and sum to 100,000 without a RangeError. Compare against the naive recursive version failing around the engine's stack limit, and log both outcomes.

## Starter

```javascript
function trampoline(fn) {
  // TODO: call fn; while result is a function, call it
}
function sumStep(n, acc) {
  // TODO: return value when done, else () => sumStep(n - 1, acc + n)
}
// TODO: trampoline(() => sumStep(100000, 0))
```

## Hints

- Each step returns either the final value or a zero-argument function producing the next step.
- The trampoline loop is where the 'recursion' happens — the call stack stays flat.
- Tail position matters: the recursive call must be the last thing, wrapped, not computed inline.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


