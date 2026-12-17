
# 043 — Walking the Bookmark Tree

## Concept

A recursive CTE has an anchor member and a recursive member joined by UNION ALL, walking parent_id links level by level.

## Task

Given a folders table (id, parent_id, name) shaped like admindash's bookmark tree, list every folder with its depth, roots at depth 0, in tree order.

## Starter

```sql
-- folders(id int, parent_id int, name text)
-- WITH RECURSIVE tree AS (anchor ... UNION ALL recursive ...)
-- TODO: finish both members and SELECT with depth

```

## Hints

- Anchor: roots are rows WHERE parent_id IS NULL, depth 0.
- Recursive member joins folders to tree ON folders.parent_id = tree.id, depth + 1.
- ORDER BY a path or depth, name to make it readable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


