
# 043 — Extract: Fishing One Member Out

## Concept

Extract<Union, { kind: 'x' }> isolates one union member so helpers can demand exactly that variant.

## Task

Define payloadOf<K extends TreeNode['kind']>(node: TreeNode, kind: K): Extract<TreeNode, { kind: K }> | undefined and use it to write a linksOnly(nodes) helper returning just the link members, typed precisely.

## Starter

```typescript
type TreeNode = { kind: 'link'; url: string } | { kind: 'folder'; children: TreeNode[] } | { kind: 'header'; label: string };
function payloadOf<K extends TreeNode['kind']>(n: TreeNode, kind: K): Extract<TreeNode, { kind: K }> | undefined { /* TODO */ }
```

## Hints

- The runtime check is node.kind === kind; the cast at return is the honest boundary.
- TreeNode['kind'] gives the union of discriminant values for the constraint.
- linksOnly's return type should name the extracted member, not TreeNode[].

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


