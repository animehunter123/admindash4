
# 040 — Flattening the Nested Toolbox

## Concept

Conditional types with infer flattening one level of nesting.

## Task

Write Flatten<T> that turns string[][] into string[] and leaves string[] alone, for normalizing tag lists that arrive sometimes nested from an over-enthusiastic import script.

## Starter

```typescript
// TODO: Flatten<T> = T extends (infer U)[][] ? U[] : T
type A = Flatten<string[][]>;
type B = Flatten<string[]>;
```

## Hints

- Match against a doubly-nested array pattern first.
- The true branch rebuilds a single-level array of the inferred element.
- Check B carefully: it should fall through to T unchanged.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


