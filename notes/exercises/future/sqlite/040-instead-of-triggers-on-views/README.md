
# 040 — Make the View Writable

## Concept

INSTEAD OF triggers make a view insertable/updatable/deletable by translating view operations into base-table writes.

## Task

The bookmark_overview view is lovely to read but refuses all writes. Add an INSTEAD OF INSERT trigger that routes an insert into the view (title, url, folder name) into the real bookmarks table — looking up or creating the folder — then insert through the view and select from the base table to prove it landed.

## Starter

```sql
-- bookmark_overview view from exercise 35
-- TODO: CREATE TRIGGER ... INSTEAD OF INSERT ON bookmark_overview ...
-- TODO: INSERT INTO bookmark_overview (title, url, folder_name) VALUES (...);
```

## Hints

- Views are read-only until you add INSTEAD OF INSERT/UPDATE/DELETE triggers.
- Inside them, NEW and OLD refer to the view's columns.
- You need one trigger per operation you want to support.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


