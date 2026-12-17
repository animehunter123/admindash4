
# 068 — Custom Format and pg_restore

## Concept

pg_dump -Fc writes a compressed archive that pg_restore can selectively restore from, including single tables.

## Task

Take a custom-format dump of the practice database, list its contents with pg_restore -l, then restore only the bookmarks table into a scratch database.

## Starter

```sql
-- Shell: pg_dump -Fc practicedb > backup.dump
-- Shell: pg_restore -l backup.dump
-- TODO: pg_restore -t bookmarks into a scratch db

```

## Hints

- -Fc is the custom format; -Fd is its directory-format sibling.
- pg_restore -l prints the archive's table of contents.
- Selective restore is the superpower plain SQL dumps do not have.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


