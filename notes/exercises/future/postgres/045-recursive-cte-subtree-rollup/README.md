
# 045 — How Big Is This Subtree?

## Concept

Walking a tree downward from one node, then aggregating, gives subtree sizes and rollups.

## Task

Pick the 'Dev' folder: count how many bookmarks live in it and all its descendants combined, where bookmarks hang off folders by folder_id.

## Starter

```sql
-- folders(id int, parent_id int, name text), bookmarks(id int, folder_id int, title text)
-- WITH RECURSIVE subtree AS (...)
-- TODO: walk down from 'Dev', then COUNT bookmarks in those folders

```

## Hints

- Anchor the recursion at the single 'Dev' row, not the roots.
- The recursive member finds children of folders already in subtree.
- Join bookmarks to the finished subtree set and COUNT.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


