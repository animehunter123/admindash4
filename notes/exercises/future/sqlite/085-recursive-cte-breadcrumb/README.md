
# 085 — Breadcrumb: You Are Here

## Concept

A recursive CTE walking parent pointers upward builds a node's breadcrumb path (root / ... / node).

## Task

Search results need to show where a bookmark lives: 'Work / Projects / admindash4 / GitHub'. Write a recursive CTE that starts at one deeply nested node and climbs to the root, assembling the breadcrumb string, and run it for two different nodes.

## Starter

```sql
WITH RECURSIVE path(id, title, parent_id, trail) AS (
  -- TODO: anchor: the target node itself
  -- TODO: step: climb to the parent, prepending its title
)
SELECT trail FROM path WHERE parent_id IS NULL;
```

## Hints

- This time anchor at the target node and recurse to its parent — direction flips versus exercise 84.
- Accumulate the path as a string, prepending each ancestor's title.
- The recursion stops at the row whose parent_id IS NULL.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


