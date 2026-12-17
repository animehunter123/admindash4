
# 086 — Count Everything in the Subtree

## Concept

A recursive CTE collecting a subtree lets you count or aggregate all descendants of a folder.

## Task

The folder list should show 'contains 42 bookmarks' counting everything nested inside, at any depth. Write a query that, given a folder id, collects its entire subtree with a recursive CTE and counts only the link nodes — then run it for a leaf folder and the root to sanity-check both ends.

## Starter

```sql
WITH RECURSIVE sub(id) AS (
  -- TODO: anchor at folder ? plus all descendants
)
-- TODO: SELECT COUNT(*) of links only, from nodes JOIN sub
```

## Hints

- Anchor at the folder itself; recurse into children collecting ids first, aggregate second.
- COUNT over the collected set (excluding the anchor if you want strict descendants).
- The same collected-id set drives subtree export, delete and move operations.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


