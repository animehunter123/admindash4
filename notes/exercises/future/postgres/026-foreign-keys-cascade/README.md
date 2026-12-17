
# 026 — Cascade: The Vanishing Shelf

## Concept

FOREIGN KEY ... ON DELETE CASCADE removes child rows automatically when their parent is deleted.

## Task

Model shelves and books with a foreign key: deleting a shelf should take its books with it, while a second authors table uses ON DELETE RESTRICT so an author with books cannot be deleted. Prove both behaviors.

## Starter

```sql
-- TODO: CREATE TABLE shelves, authors, books with two different FK actions
-- TODO: INSERT, DELETE a shelf, attempt to DELETE a busy author

```

## Hints

- Put ON DELETE CASCADE on books.shelf_id and RESTRICT on books.author_id.
- Count books before and after the shelf delete.
- The RESTRICT attempt should fail loudly — that failure is the success.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


