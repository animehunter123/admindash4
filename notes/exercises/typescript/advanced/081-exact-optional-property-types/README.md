
# 081 — Absent Is Not undefined (If You Say So)

## Concept

exactOptionalPropertyTypes distinguishes a missing property from one present with value undefined, changing what assignments compile.

## Task

With the flag on, model a NodePatch where title?: string rejects an explicit undefined, write applyPatch that treats 'key absent' vs 'key present' differently using the in operator, and show the assignment that the flag forbids.

## Starter

```typescript
// tsconfig: "exactOptionalPropertyTypes": true
type NodePatch = { title?: string; pinned?: boolean };
// TODO: const bad: NodePatch = { title: undefined } — observe
// TODO: applyPatch with `in` checks
```

## Hints

- 'title' in patch detects presence even when the value were undefined.
- Spreading a patch with an explicit undefined key can clobber values — that is the bug class this flag exposes.
- To allow explicit undefined deliberately, write title?: string | undefined.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


