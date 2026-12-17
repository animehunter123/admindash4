
# 083 — One Table to Hold the Whole Tree

## Concept

Modeling a bookmark tree in SQL: one nodes table with id, parent_id (self-FK), kind (folder/link), title, url, sort_order.

## Task

Design the single table that will hold admindash's whole bookmark tree: folders and links as rows, parent pointers for nesting, a kind discriminator, and a per-sibling sort order. Add CHECKs so a folder cannot have a URL and a link must have one, then seed a small three-level tree.

## Starter

```sql
CREATE TABLE nodes (
  id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES nodes(id), -- TODO: cascade choice
  kind TEXT NOT NULL, -- TODO: CHECK kind IN ('folder','link')
  title TEXT NOT NULL, url TEXT, sort_order INTEGER NOT NULL DEFAULT 0
);
```

## Hints

- Folders have NULL url; links have a url — a CHECK can enforce that shape per kind.
- ON DELETE CASCADE on parent_id makes subtree deletion one statement — decide if that is power or danger.
- sort_order as an integer per sibling group leaves gaps (10, 20, 30) for cheap inserts.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


