
# 066 — Validating a Tree, All the Way Down

## Concept

Recursive data needs recursive validation: a folder guard calls the node guard on every child, with the function referencing itself.

## Task

Write isTreeNode(x: unknown): x is TreeNode handling link/header leaves and folder children recursively, reject a tree whose grandchild is malformed, and cap depth with a parameter to survive hostile cyclic-ish payloads.

## Starter

```typescript
function isTreeNode(x: unknown, depth = 0): x is TreeNode {
  // TODO: discriminant check, then per-kind fields, folders recurse with depth + 1
}
```

## Hints

- A depth cap (say 50) turns pathological input into a clean rejection.
- The discriminant check comes first; field checks differ per kind.
- Self-reference in a function declaration is fine — hoisting is your friend.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


