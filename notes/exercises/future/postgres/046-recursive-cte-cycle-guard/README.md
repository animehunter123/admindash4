
# 046 — Loop Insurance for Trees

## Concept

Recursive CTEs loop forever on cyclic data unless guarded with a path check or the built-in CYCLE clause (PG14+).

## Task

Someone created a folder whose parent chain loops back on itself: write the tree walk so it terminates, marking the row where the cycle closes instead of spinning forever.

## Starter

```sql
-- folders(id int, parent_id int, name text) -- contains a cycle!
-- WITH RECURSIVE tree AS (...)
-- TODO: add a cycle guard (path array check or CYCLE clause)

```

## Hints

- Track visited ids in an array path; stop when id = ANY(path).
- PG14+ offers SEARCH and CYCLE clauses that do this declaratively.
- Test termination first, prettiness second.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


