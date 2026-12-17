
# 087 — Move a Folder Without Eating Itself

## Concept

Moving a subtree means updating one parent_id — but first proving the target is not inside the moving subtree (cycle check).

## Task

Drag-and-drop folder moves have one catastrophic case: dropping a folder into its own grandchild. Implement a safe move in SQL — collect the moving folder's subtree, refuse (with a rolled-back transaction) if the destination sits inside it, otherwise reparent — and test both the legal move and the forbidden one.

## Starter

```sql
BEGIN;
-- TODO: collect subtree ids of the node being moved
-- TODO: abort if the destination folder is among them
-- TODO: UPDATE nodes SET parent_id = ? WHERE id = ?;
COMMIT;
```

## Hints

- Reuse exercise 86's subtree collection: if the new parent is in the moved node's subtree, refuse.
- Do the check and the UPDATE inside one transaction so nothing can slip between them.
- sort_order of the moved node should be re-assigned in its new sibling group.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


