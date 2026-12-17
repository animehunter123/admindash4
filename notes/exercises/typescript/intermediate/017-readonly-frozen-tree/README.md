
# 017 — Look, Do Not Touch

## Concept

The Readonly<T> utility type and readonly properties.

## Task

Define FrozenNode = Readonly<TreeNode> and write renderNode(n: FrozenNode) for a read-only preview, then attempt a mutation inside a scratch line and confirm the compiler plays bouncer.

## Starter

```typescript
type TreeNode = { id: string; title: string; children: TreeNode[] };
// TODO: FrozenNode, renderNode, one forbidden mutation to delete after
```

## Hints

- Readonly is shallow too: children is readonly as a property, but the array itself needs its own treatment.
- ReadonlyArray<TreeNode> or readonly TreeNode[] handles the array side.
- The mutation error is the deliverable — read its wording carefully.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


