
# 039 — No Deleting the Locked Folder

## Concept

RAISE(ABORT, 'message') inside a trigger vetoes the statement that fired the trigger.

## Task

Some folders are system folders and must never be deleted, no matter which buggy client asks. Write a BEFORE DELETE trigger on folders that aborts the delete with a clear message when the folder is locked, and demonstrate one blocked and one allowed deletion.

## Starter

```sql
-- folders(id, name, locked)
-- TODO: BEFORE DELETE trigger: abort when OLD.locked = 1
-- TODO: try deleting a locked and an unlocked folder
```

## Hints

- RAISE(ABORT, ...) rolls back the current statement and returns your message as the error.
- A BEFORE DELETE trigger with a SELECT RAISE(...) WHERE condition is the classic guard pattern.
- RAISE(IGNORE) silently skips the rest of the trigger and the triggering statement for that row.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


