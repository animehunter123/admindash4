
# 095 — Moving a Subtree Safely

## Concept

Reparenting a folder is one UPDATE of its parent_id — descendants follow automatically in an adjacency model; a recursive check prevents cycles.

## Task

Write the admindash drag-and-drop move in SQL: before reparenting folder X under folder Y, use a recursive CTE to prove Y is not inside X's subtree (which would create a cycle), then perform the move and a position update in one transaction.

## Starter

```sql
-- nodes(id, tree, parent_id, kind, title, position)
-- BEGIN; WITH RECURSIVE subtree AS (...) SELECT check...
-- TODO: UPDATE nodes SET parent_id = :new_parent WHERE id = :folder
-- COMMIT;

```

## Hints

- Walk DOWN from X: if Y appears, the move is illegal.
- This is the recursive-guard pattern from the cycle exercise, aimed at a write.
- Update positions of old and new siblings in the same transaction to keep order dense.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


