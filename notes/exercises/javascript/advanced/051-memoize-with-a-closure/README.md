
# 051 — Memoize with a Closure

## Concept

A closure over a Map cache turns repeated expensive calls into lookups.

## Task

Write memoize(fn) that caches results by JSON-stringified arguments in a closure-held Map. Wrap a deliberately slow recursive-free function (count its real executions with a counter) and prove the second identical call is instant and does not re-run fn.

## Starter

```javascript
function memoize(fn) {
  // TODO: closure cache; check before calling fn
}
let runs = 0;
const slow = (n) => { runs++; return n * n; };
// TODO: memoize slow, call twice with same and different args, log runs
```

## Hints

- The cache must live outside the returned function but inside memoize — that is the closure.
- JSON.stringify(argsArray) makes a usable key for plain-data arguments; note its limits.
- Return the cached value on a hit without touching fn, and count fn runs to prove it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


