
# 065 — Promise.any: First Success Wins

## Concept

Promise.any resolves with the first fulfilled promise and rejects with an AggregateError only if all reject.

## Task

Three mirror servers respond at random delays and two of them fail. Use Promise.any to take the first successful response, and in the all-fail case catch the AggregateError and list every underlying error from its .errors array.

## Starter

```javascript
function mirror(name, ms, ok) {
  return new Promise((res, rej) => setTimeout(() => ok ? res(name) : rej(new Error(name + ' down')), ms));
}
// TODO: Promise.any over three mirrors; handle the all-down case
```

## Hints

- any is race's optimistic sibling: rejections are ignored until none are left.
- The rejection value is an AggregateError — read its .errors, not .message, for details.
- Randomize ok/delay across runs to see both outcomes; make one run deterministically all-fail.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


