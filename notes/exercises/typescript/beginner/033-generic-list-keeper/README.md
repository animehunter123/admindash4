
# 033 — Generic List Keeper

## Concept

Generic arrays: a function accepting T[] and returning T or T[].

## Task

A zookeeper needs the last animal from any list. Write a generic lastOf function that accepts an array of T and returns the final element (or undefined for an empty list), and test it on string and number arrays.

## Starter

```typescript
// TODO: write generic lastOf
function lastOf(items) {
  return items[items.length - 1];
}
lastOf(['ant', 'bear']);
lastOf([3, 1, 4]);
```

## Hints

- The parameter type is T[] and the return type includes undefined.
- Indexing an empty array yields undefined — let the return type admit it.
- Inference picks T separately at each call site.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


