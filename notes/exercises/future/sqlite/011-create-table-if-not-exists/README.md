
# 011 — The Table That Refuses to Panic

## Concept

CREATE TABLE IF NOT EXISTS makes schema setup re-runnable without errors.

## Task

Your bookmark app's setup script runs on every launch, and the second run currently explodes. Write a setup script that creates a bookmarks table only when it is missing, then run the whole script twice in the sqlite3 CLI to prove both runs succeed.

## Starter

```sql
-- setup.sql — safe to run twice
-- TODO: create bookmarks(id, url, title) only if missing
-- TODO: insert one seed row

```

## Hints

- The guard phrase goes between TABLE and the table name.
- Run it with .read setup.sql twice in the CLI and compare the output.
- IF NOT EXISTS silences the error; it does not update an existing table's shape.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


