
# 067 — pg_dump: The Plain Escape Pod

## Concept

pg_dump exports a database as SQL text; psql replays it to restore, giving a portable, readable backup.

## Task

Dump your practice database to backup.sql, create a fresh database practice2, restore into it, and verify one table's row count matches the original.

## Starter

```sql
-- Shell: pg_dump practicedb > backup.sql
-- Shell: createdb practice2 && psql practice2 < backup.sql
-- TODO: compare SELECT count(*) in both databases

```

## Hints

- pg_dump runs from the shell, not inside psql.
- --table=name dumps just one table when the whole DB is overkill.
- Restore errors about existing objects are normal when replaying into a non-empty DB.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


