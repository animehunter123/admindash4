
# 047 — REPLACE the Row, Lose the Counters

## Concept

INSERT OR REPLACE deletes the conflicting row and inserts a fresh one, while INSERT OR IGNORE skips it — with very different side effects.

## Task

A row with visit_count 9 meets INSERT OR REPLACE and comes back with visit_count 0 and a new id — a small tragedy. Reproduce that, then reset and try INSERT OR IGNORE instead, and write down exactly what each variant did to the row, its id and its counters.

## Starter

```sql
-- bookmarks(id INTEGER PRIMARY KEY, url UNIQUE, visit_count DEFAULT 0)
-- TODO: seed a row with visit_count = 9
-- TODO: try INSERT OR REPLACE with no visit_count; inspect
-- TODO: reset, try INSERT OR IGNORE; inspect
```

## Hints

- REPLACE fires DELETE triggers and cascades on the old row; IGNORE does neither.
- REPLACE gives the row a new rowid and resets omitted columns to defaults.
- Run both variants against a table with an audit trigger (exercise 37) to see the difference in the log.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


