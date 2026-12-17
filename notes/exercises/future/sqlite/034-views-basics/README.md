
# 034 — A View Is a Query with a Name

## Concept

CREATE VIEW stores a named query that behaves like a read-only table.

## Task

Every part of the app asks for unread bookmarks with the same WHERE clause, copied and pasted until it drifts. Create a view unread_bookmarks over your bookmarks table, query it like a table, and add a WHERE on top of the view to prove views compose.

## Starter

```sql
-- TODO: CREATE VIEW unread_bookmarks AS SELECT ... WHERE status = 'unread';
-- TODO: SELECT * FROM unread_bookmarks ORDER BY title;
```

## Hints

- A view stores no data — it re-runs its SELECT each time you query it.
- You SELECT from a view exactly like a table, with WHERE and ORDER BY.
- DROP VIEW removes the definition and touches no underlying data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


