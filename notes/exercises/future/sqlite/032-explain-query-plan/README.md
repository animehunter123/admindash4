
# 032 — Reading the Planner's Mind

## Concept

EXPLAIN QUERY PLAN shows whether SQLite scans a table or searches an index, and what it sorts.

## Task

Your bookmark query feels slow and feelings are not data. Run EXPLAIN QUERY PLAN on a folder-filtered, date-sorted SELECT, write down in comments what each line of the plan says, then add an index and re-run the plan to prove the scan (and ideally the separate sort) is gone.

## Starter

```sql
-- bookmarks(id, folder_id, title, created_at)
EXPLAIN QUERY PLAN SELECT * FROM bookmarks WHERE folder_id = 3 ORDER BY created_at;
-- TODO: add an index that removes both the scan and the sort
```

## Hints

- SCAN means every row was read; SEARCH means an index narrowed it down.
- Look for 'USING INDEX' and 'USE TEMP B-TREE FOR ORDER BY' lines.
- Run the plan before and after adding an index to see the plan change.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


