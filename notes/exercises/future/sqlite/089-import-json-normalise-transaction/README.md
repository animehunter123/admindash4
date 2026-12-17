
# 089 — The Migration, in One Transaction

## Concept

A migration transaction shreds staged JSON into normalized tables (nodes + tags + junction) atomically, reusing upserts for idempotency.

## Task

Now the real migration: inside one transaction, turn the staged JSON bookmarks into nodes in your tree table — resolving each bookmark's folder path into nested folder rows, upserting links by URL, and exploding each bookmark's tag array into tags plus junction rows. Run it twice to prove the second run changes nothing.

## Starter

```sql
BEGIN;
-- TODO: create-or-find folder nodes from each bookmark's folder path
-- TODO: INSERT link nodes ... ON CONFLICT(url) DO UPDATE ... RETURNING id
-- TODO: explode tags with json_each, upsert tags, wire junction
COMMIT;
```

## Hints

- Do the whole shred inside BEGIN...COMMIT so a bad record cannot half-import.
- Tags need INSERT-then-select-id or upsert-with-RETURNING to wire the junction rows.
- Folder paths in the JSON ('Work/Projects') map to nested folder nodes — create-or-find each segment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


