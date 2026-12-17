
# 070 — structuredClone Deep Copy

## Concept

structuredClone() deep-copies values including Date, Map, Set and cycles, where JSON copying fails.

## Task

Deep-copy a state object containing a Date, a Map, a nested array and a self-reference using structuredClone. Mutate the copy at depth and prove the original is untouched, then run the JSON copy attempt on the same object and catalog exactly how it fails or corrupts data.

## Starter

```javascript
const state = { when: new Date(), tags: new Map([['a', 1]]), items: [{ n: 1 }] };
state.self = state;
// TODO: structuredClone, mutate deep, verify original
// TODO: try the JSON round-trip in try/catch and note the damage
```

## Hints

- structuredClone handles the cycle; JSON.stringify throws on it — catch and log that.
- Functions and DOM nodes still cannot be cloned; a function property throws DataCloneError.
- Check the cloned Date is a real Date (getTime works) — JSON would have made it a string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


