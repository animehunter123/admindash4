
# 023 — Borrowing Someone Else's Parameters

## Concept

The Parameters<F> utility type extracting a function's parameter tuple.

## Task

A library handler onSave(id: string, opts: { silent: boolean }) exists; use Parameters to build a wrapper that queues calls with exactly the same arguments, tuple and all, without redeclaring them.

## Starter

```typescript
declare function onSave(id: string, opts: { silent: boolean }): void;
type SaveArgs = // TODO: Parameters<typeof onSave>
// TODO: queueCall(...args: SaveArgs)
```

## Hints

- Parameters returns a tuple type, so spread it into the wrapper's parameter list.
- Index the tuple with [0] and [1] to see the individual types.
- If onSave gains a parameter later, your wrapper updates for free.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


