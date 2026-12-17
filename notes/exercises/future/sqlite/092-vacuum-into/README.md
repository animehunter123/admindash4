
# 092 — VACUUM INTO a Tidy Copy

## Concept

VACUUM INTO 'file.db' writes a clean, defragmented copy of the database in one command.

## Task

Months of deletes have left your database file mostly empty pages. Use VACUUM INTO to produce a compacted copy, compare page counts and file sizes, and note in a comment how this differs from both plain VACUUM and .backup.

## Starter

```sql
PRAGMA page_count; PRAGMA freelist_count;
-- TODO: VACUUM INTO 'bookmarks-clean.db';
-- TODO: open the copy and compare its pragmas
```

## Hints

- VACUUM INTO needs the destination to not exist yet.
- Unlike plain VACUUM it does not touch the original — it is a tidy backup.
- Compare file sizes and page_count/freelist_count pragmas before and after.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


