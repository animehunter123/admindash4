
# 059 — data-* Attributes, Typed-ish

## Concept

DOMStringMap and dataset access patterns with narrowing.

## Task

Write readNodeId(el: HTMLElement): string that reads el.dataset.nodeId, treats undefined as a bug worth throwing over, and returns a plain string — the dataset is a stringly-typed neighborhood, so check at the door.

## Starter

```typescript
// TODO: readNodeId(el: HTMLElement): string — throw if dataset.nodeId missing
// dataset keys are camelCase versions of data-* attributes
```

## Hints

- dataset.nodeId corresponds to data-node-id in the HTML.
- Every dataset value is string | undefined — never number, however numeric it looks.
- Parse numbers explicitly with Number() at the boundary if you need them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


