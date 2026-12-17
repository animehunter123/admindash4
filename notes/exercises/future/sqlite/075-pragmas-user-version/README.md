
# 075 — Stamp the Schema Version

## Concept

PRAGMA user_version stores an integer schema version in the database header for your own migration logic.

## Task

Your app needs to know which schema version a database file is at before touching it. Read user_version on a fresh database, perform a small migration, set the version to 1, close and reopen the file, and show the version persisted — the seed of a real migration system.

## Starter

```sql
PRAGMA user_version;          -- starts at 0
-- TODO: apply 'migration 1' (any ALTER), then set user_version = 1
-- TODO: reopen the file and read it back
```

## Hints

- user_version defaults to 0 and survives in the file — it is yours, SQLite never changes it.
- Pair it with application_id if you also want to stamp which app owns the file.
- Read it at startup; run only the migrations above the stored version; then bump it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


