
# 084 — Print the Tree, Indented

## Concept

A recursive CTE over parent_id walks a tree top-down, computing depth for indentation.

## Task

Print the whole bookmark tree as one indented listing — root folders, their children, their children — from the nodes table of exercise 83. Write the recursive CTE that walks parent pointers top-down carrying a depth, and order siblings by sort_order so the listing matches the intended arrangement.

## Starter

```sql
WITH RECURSIVE tree(id, title, depth) AS (
  -- TODO: anchor: roots at depth 0
  -- TODO: UNION ALL: children at depth + 1, ordered by sort_order
)
SELECT id, title, depth FROM tree;
```

## Hints

- Anchor on the roots (parent_id IS NULL); the recursive step joins nodes on parent_id = the CTE's id.
- Carry a depth column: anchor 0, step depth + 1.
- Indent in SQL with printf or by repeating a string depth times — or return depth and let the display layer indent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


