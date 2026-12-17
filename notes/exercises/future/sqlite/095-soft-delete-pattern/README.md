
# 095 — Delete Nothing (Softly)

## Concept

Soft delete via a deleted_at timestamp plus a partial index and a view keeps deleted rows recoverable but invisible.

## Task

Users keep deleting bookmarks and immediately regretting it. Implement soft delete: a deleted_at column, a view that shows only live bookmarks, delete and restore operations as updates, and a purge that hard-deletes tombstones older than 30 days. Prove a restored bookmark returns with its tags intact.

## Starter

```sql
-- bookmarks gains deleted_at TEXT (NULL = alive)
-- TODO: a live_bookmarks view excluding tombstones
-- TODO: 'delete' and 'restore' as UPDATEs; a purge DELETE for old tombstones
```

## Hints

- 'Deleting' becomes UPDATE ... SET deleted_at = datetime('now'); real DELETE happens later or never.
- The live-rows view from exercise 34 hides tombstones from normal queries.
- A partial index WHERE deleted_at IS NULL keeps live-row indexes lean.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


