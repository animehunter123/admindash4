
# 067 — FTS Without the Double Entry

## Concept

An external-content FTS5 table (content='bookmarks') plus sync triggers keeps search in step with a normal table without duplicating text.

## Task

Storing bookmark text twice (table plus FTS) invites drift. Switch to an external-content FTS5 table that reads from bookmarks, add the three sync triggers so inserts, updates and deletes stay searchable, backfill with the rebuild command, and prove an edited bookmark is found by its new words and not its old ones.

## Starter

```sql
-- bookmarks(id, title, body) is the source of truth
-- TODO: CREATE VIRTUAL TABLE ... USING fts5(..., content='bookmarks', content_rowid='id')
-- TODO: three sync triggers; rebuild command to backfill
```

## Hints

- content_rowid='id' links FTS rows to the source table's key.
- The three triggers are AFTER INSERT, AFTER UPDATE and AFTER DELETE — the delete/update ones use the special 'delete' command insert into the FTS table.
- Forgetting the UPDATE trigger is the classic cause of ghost results for deleted text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


