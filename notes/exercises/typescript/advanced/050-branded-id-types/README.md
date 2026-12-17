
# 050 — Branded IDs: Numbers That Know Their Job

## Concept

A brand (number & { readonly __brand: 'NodeId' }) makes structurally identical numbers incompatible across domains at compile time.

## Task

Define NodeId and BoardId brands, constructor functions asNodeId/asBoardId that validate positivity, and a getNode(id: NodeId) that refuses a BoardId and a bare number under @ts-expect-error.

## Starter

```typescript
type NodeId = number & { readonly __brand: 'NodeId' };
type BoardId = number & { readonly __brand: 'BoardId' };
function asNodeId(n: number): NodeId { /* TODO: validate + cast */ }
```

## Hints

- The brand field exists only at type level; the cast inside the constructor is the toll booth.
- Runtime cost is zero — the brand vanishes in emitted JS.
- Arithmetic on a branded id returns plain number, losing the brand; note it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


