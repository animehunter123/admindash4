
# 064 — psql Detective Kit

## Concept

Backslash meta-commands (\d, \dt, \l, \du, \timing) inspect the server without writing SQL.

## Task

Go on a psql scavenger hunt in your practice database: list databases, roles, tables and one table's full definition (indexes and constraints included), with timing on, capturing the session into a file with \o.

## Starter

```sql
-- In psql (not SQL): \l  \du  \dt  \d+ tablename
-- TODO: \timing on, run a query, \o out.txt to capture, \o to stop

```

## Hints

- \d+ adds sizes and descriptions to \d.
- \e opens your editor on the current query buffer.
- \o file redirects query output — handy evidence for the hunt.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


