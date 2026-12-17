
# 038 — updated_at, Stamped Automatically

## Concept

A BEFORE UPDATE trigger can maintain a column, e.g. stamping updated_at on every change.

## Task

Bookmarks have created_at but nothing records edits, so 'recently changed' is guesswork. Add an updated_at column and a BEFORE UPDATE trigger that stamps it with the current timestamp on every update, then edit a bookmark and show the stamp changed while created_at did not.

## Starter

```sql
-- bookmarks gains an updated_at column (exercise 12 skills)
-- TODO: CREATE TRIGGER touch_bookmark BEFORE UPDATE ON bookmarks ...
-- TODO: UPDATE a title, then SELECT title, updated_at
```

## Hints

- In an UPDATE trigger, NEW is the post-update row and OLD is the pre-update row.
- SQLite triggers cannot assign to NEW directly; the common pattern is a small self-UPDATE keyed by NEW.rowid — watch out for trigger recursion.
- Check PRAGMA recursive_triggers if your self-update loops.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


