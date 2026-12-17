
# 097 — Moving Nodes Without Eating the Tree

## Concept

A move operation must refuse to drop a folder into its own descendant; expressing the operation as data (a MoveOp) separates validation from mutation.

## Task

Define MoveOp { draggedId, targetId, position } and applyMove(root, op): Result<TreeNode, string> that rejects self/descendant drops, missing ids and header targets, returning a new tree immutably on success.

## Starter

```typescript
type MoveOp = { draggedId: number; targetId: number; position: 'before' | 'after' | 'inside' };
// TODO: contains(root, ancestorId, descendantId) check + immutable rebuild
```

## Hints

- Check containment first: is target inside the dragged folder's subtree?
- Remove-then-insert mirrors the server move you built in the Axum capstone.
- Immutable rebuild via map/filter recursion keeps the original tree untouched for undo.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


