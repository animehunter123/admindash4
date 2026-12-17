
# 098 — Capstone: Strict-Mode Cleanup

## Concept

Applying annotations, narrowing, and null handling to make a loose snippet strict-safe.

## Task

Take a deliberately loose snippet — unannotated parameters, a possibly-null lookup, and an any-typed parse — and rewrite it fully typed so it would pass strict mode, changing no runtime behavior.

## Starter

```typescript
function parse(input) { return JSON.parse(input); }
let el = document.querySelector('#out');
el.textContent = 'done';
// TODO: rewrite all three pieces strict-safe
```

## Hints

- Give parse a string parameter and treat its result as unknown.
- The element needs a null guard or a typed generic select before use.
- Work error by error, in the order tsc would report them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


