
# 059 — WeakMap Private Data

## Concept

WeakMap keys must be objects, are held weakly, and are not enumerable — ideal for per-instance private state.

## Task

Rebuild the closure-private-data pattern with a module-level WeakMap: a Counter class stores its count in the WeakMap keyed by instance, exposing only inc() and value. Show the entry vanishes from reach (conceptually) when the instance is dropped, and that WeakMap has no size or iteration.

## Starter

```javascript
const counts = new WeakMap();
class Counter {
  // TODO: constructor sets counts.set(this, 0)
  // TODO: inc() and get value() via the WeakMap
}
// TODO: two independent counters; note what counts.keys does (nothing!)
```

## Hints

- WeakMap get/set take the instance itself as the key: counts.get(this).
- Weak keys allow garbage collection — that is the whole point versus a normal Map.
- Attempting counts.size or spreading it demonstrates the non-enumerability by failing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


