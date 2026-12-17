
# 077 — IDs With a Brand On Them

## Concept

Branded (nominal) types via intersection with a unique symbol brand.

## Task

Create type NodeId = string & { readonly __brand: 'NodeId' } with a toNodeId(s: string) constructor, then type deleteNode(id: NodeId) so passing a raw user-id string — same runtime type, wrong paperwork — fails to compile.

## Starter

```typescript
// TODO: type NodeId = string & { readonly __brand: 'NodeId' }
// TODO: toNodeId(s: string): NodeId and deleteNode(id: NodeId)
```

## Hints

- The brand is a phantom property: it exists only in the type system.
- The constructor performs the one sanctioned cast, ideally after a format check.
- A plain string is not assignable to the branded type; the branded type is assignable to string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


