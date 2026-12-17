
# 050 — Backfilling Without Tears

## Concept

A data migration updates existing rows (separate from pure schema DDL), often batched to avoid one giant lock.

## Task

A new slug column must be filled for 10,000 existing bookmarks from their titles (lowercase, spaces to dashes — your SQL's string functions can do a simple version). Write the migration to add the column nullable, backfill it, then set it NOT NULL — and say why that order beats doing it all in one ALTER.

## Starter

```rust
-- TODO: ALTER TABLE bookmarks ADD COLUMN slug TEXT;
-- TODO: UPDATE bookmarks SET slug = ... WHERE slug IS NULL;
-- TODO: ALTER TABLE ... SET NOT NULL (syntax varies by backend)
```

## Hints

- Adding a NOT NULL column with no default fails or rewrites the whole table on a populated database.
- Splitting steps lets each deploy stage stay safe: old code tolerates a nullable column.
- For truly huge tables, batching by id ranges avoids one monstrous transaction — note where you'd split.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


