
# 093 — Migrations That Know Their Place

## Concept

A user_version-driven migration runner applies numbered schema changes in order, each in its own transaction.

## Task

Grow the throwaway version stamp of exercise 75 into a real migration script: three numbered migrations (add a column, add another, create a table), each applied only if user_version is below its number, each in its own transaction, bumping the version as it lands. Run the script on a v0 database and again on the migrated one.

## Starter

```sql
-- migrations: 1 = add favicon_url, 2 = add updated_at, 3 = create tags
-- TODO: read user_version; apply only the pending ones; bump after each
-- TODO: run the script twice — second run must apply nothing
```

## Hints

- The runner reads PRAGMA user_version, applies every migration above it in order, and updates the version after each success.
- A failed migration must roll back without bumping the version — transaction per migration.
- Keep migrations append-only: never edit one that has shipped.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


