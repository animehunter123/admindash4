
# 044 — Breadcrumbs Down the Tree

## Concept

Recursive CTEs can accumulate a path string (or array) as they descend, producing breadcrumbs per node.

## Task

Extend the folder walk so every folder also reports its full breadcrumb like 'Bookmarks / Dev / Rust', built by concatenating names along the descent.

## Starter

```sql
-- folders(id int, parent_id int, name text)
-- WITH RECURSIVE tree AS (... path text ...)
-- TODO: accumulate path in both members

```

## Hints

- Anchor path is just the root's name.
- Recursive step: tree.path || ' / ' || folder.name.
- An array path (path || folder.id) sorts more reliably than the string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


