
# 016 — The ID That Never Comes Back

## Concept

AUTOINCREMENT guarantees monotonically increasing rowids by never reusing a deleted max id, unlike a plain INTEGER PRIMARY KEY.

## Task

Your audit log must never recycle an id, or old references will point at the wrong entry. Build two tables — one plain INTEGER PRIMARY KEY, one AUTOINCREMENT — insert and delete the top row in each, insert again, and compare which new id each table hands out.

## Starter

```sql
CREATE TABLE plain (id INTEGER PRIMARY KEY, note TEXT);
CREATE TABLE strict_ids (id INTEGER PRIMARY KEY AUTOINCREMENT, note TEXT);
-- TODO: insert 3 rows in each, delete id 3, insert one more
-- TODO: compare the new ids
```

## Hints

- A plain INTEGER PRIMARY KEY reuses max(rowid)+1 after the max row is deleted.
- AUTOINCREMENT tracks the high-water mark in the sqlite_sequence table — peek at it.
- AUTOINCREMENT costs a little performance; use it only where id reuse would be a bug.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


