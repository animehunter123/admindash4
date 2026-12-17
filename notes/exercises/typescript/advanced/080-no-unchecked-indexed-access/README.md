
# 080 — Indexing Is a Promise You Can't Keep

## Concept

noUncheckedIndexedAccess makes every index read T | undefined, forcing guards where code previously assumed presence.

## Task

Take a small snippet using array indexing and Record lookups that compiles without the flag, enable the flag, and fix every new error with narrowing (not non-null assertions), listing each fix in comments.

## Starter

```typescript
// tsconfig: "noUncheckedIndexedAccess": true
declare const byId: Record<number, Node>;
const first = [1, 2, 3][0]; // type changes under the flag
// TODO: lookup + guard patterns
```

## Hints

- arr[0] becomes number | undefined — even for a literal array.
- Destructuring const [first] = arr has the same widened type.
- A local mustGet helper with a throw is a legitimate pattern for truly-invariant indexes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


