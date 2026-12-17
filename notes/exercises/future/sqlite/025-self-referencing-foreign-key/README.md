
# 025 — Folders All the Way Down

## Concept

A self-referencing foreign key (parent_id REFERENCES the same table) models a tree in one table.

## Task

Bookmark folders nest: Work contains Projects, which contains admindash4. Create one folders table whose parent_id references its own id (NULL for roots), insert a three-level tree plus a second root, and write a query that lists each folder next to its parent's name.

## Starter

```sql
CREATE TABLE folders (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id INTEGER -- TODO: REFERENCES folders(id)
);
-- TODO: insert roots and children, then self-JOIN for parent names
```

## Hints

- A self-JOIN needs two aliases of the same table, e.g. child and parent.
- Use a LEFT JOIN so root folders (parent_id NULL) still appear.
- This single table is the foundation for the recursive CTE exercises later in the track.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


