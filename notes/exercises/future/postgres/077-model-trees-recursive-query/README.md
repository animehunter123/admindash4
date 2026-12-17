
# 077 — Rendering a Tree from Postgres

## Concept

A recursive CTE over the nodes table returns a whole admindash tree flattened with depth and path, ready to render nested HTML.

## Task

Write the one query a Postgres-backed admindash would run per page: the full 'bookmarks' tree with depth, breadcrumb path and sort path, ordered so a simple loop can emit nested lists.

## Starter

```sql
-- nodes(id, tree, parent_id, kind, title, url, position)
-- WITH RECURSIVE walk AS (...)
-- TODO: anchor roots of tree='bookmarks', recurse, ORDER BY sort path

```

## Hints

- Carry an int-array sort path: anchor ARRAY[position], step path || child position.
- ORDER BY sort_path yields true tree order, unlike ORDER BY depth.
- Filter tree='bookmarks' in the anchor so the other tree never leaks in.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


