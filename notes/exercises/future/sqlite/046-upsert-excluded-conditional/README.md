
# 046 — Refresh the Title, Keep the Count

## Concept

ON CONFLICT(col) DO UPDATE SET col = excluded.col refreshes specified columns from the would-be-inserted row.

## Task

Re-importing a bookmark should refresh its title but never reset its visit_count, and should not even count as a change when the title is identical. Write an upsert that updates only the title on conflict, guarded so the update happens only when the incoming title differs, and demonstrate all three cases: new row, changed title, same title.

## Starter

```sql
-- bookmarks(url UNIQUE, title, visit_count)
-- TODO: INSERT ... ON CONFLICT(url) DO UPDATE SET title = excluded.title
-- TODO: ... WHERE excluded.title <> bookmarks.title
```

## Hints

- excluded.column refers to the value the INSERT tried to write.
- You choose which columns update — untouched columns keep their old values.
- Add a WHERE clause to the DO UPDATE to make the update conditional (e.g. only when the title actually changed).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


