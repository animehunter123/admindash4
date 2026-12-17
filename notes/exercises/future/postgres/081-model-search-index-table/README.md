
# 081 — A Search Index Table for Bookmarks

## Concept

A denormalized search table (node_id, breadcrumb, tags, tsvector) precomputes what admindash's search needs per bookmark.

## Task

Build a bookmark_search table fed from the nodes tree: one row per link with its breadcrumb text, tags array and a weighted tsvector (title A, tags B, breadcrumb C), GIN-indexed, plus the ranked search query over it.

## Starter

```sql
-- nodes(...) from the trees exercise; bookmark_search(node_id PK, breadcrumb text, tags text[], vec tsvector)
-- TODO: populate via recursive CTE + setweight; CREATE GIN INDEX
-- TODO: ranked search SELECT

```

## Hints

- Reuse the breadcrumb recursive CTE to fill the table in one INSERT SELECT.
- setweight layers title/tags/breadcrumb importance into one vector.
- This mirrors admindash's in-memory search index — same idea, database edition.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


