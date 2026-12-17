
# 048 — Up, Down, Up Again

## Concept

Reversible migrations (sqlx migrate add -r) come in up/down pairs so a change can be undone cleanly.

## Task

Add a reversible migration that adds a pinned column to bookmarks, run it up, revert it with the CLI, and run it up once more. Check the column's existence after each step like a lift operator announcing floors.

## Starter

```rust
# TODO: sqlx migrate add -r add_pinned_to_bookmarks
# up file: ALTER TABLE ... ; down file: the exact opposite
# TODO: migrate run / migrate revert / migrate run
```

## Hints

- The down file must be the precise inverse — for ADD COLUMN that is DROP COLUMN.
- migrate revert undoes only the most recent migration by default.
- Simple (non-reversible) migrations cannot be reverted by the CLI; that asymmetry is the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


