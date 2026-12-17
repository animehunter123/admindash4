
# 017 — One URL, One Bookmark

## Concept

A UNIQUE column constraint rejects duplicate values at insert time.

## Task

Users keep bookmarking the same URL five times and blaming the app. Add a UNIQUE constraint on the url column of a fresh bookmarks table, insert a URL once, then try to insert it again and capture the exact error SQLite raises.

## Starter

```sql
CREATE TABLE bookmarks (
  id INTEGER PRIMARY KEY,
  url TEXT -- TODO: make duplicates impossible
);
-- TODO: insert the same url twice and note the error
```

## Hints

- The constraint keyword goes right after the column type.
- The error names the table and column that collided.
- UNIQUE treats NULLs as distinct — multiple NULL urls are allowed; test it if you like.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


