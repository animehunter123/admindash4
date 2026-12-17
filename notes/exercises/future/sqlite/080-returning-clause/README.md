
# 080 — RETURNING: No Second Query Needed

## Concept

RETURNING returns rows affected by INSERT/UPDATE/DELETE in the same statement, e.g. the new row's id.

## Task

Inserting a bookmark and then asking 'so, what id did I get?' takes a second query — unless it does not. Use RETURNING to get the new id from an INSERT, the new counter from an UPDATE, and the title of a row you DELETE, all in single statements.

## Starter

```sql
-- TODO: INSERT INTO bookmarks (url, title) VALUES (...) RETURNING id;
-- TODO: UPDATE bookmarks SET visit_count = visit_count + 1 WHERE id = ? RETURNING visit_count;
-- TODO: DELETE ... RETURNING title
```

## Hints

- RETURNING goes at the very end of the statement and takes a column list or *.
- It works on all three write statements — try it on an UPDATE that bumps visit_count.
- Chaining the returned id into the next insert is the pattern this unlocks.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


