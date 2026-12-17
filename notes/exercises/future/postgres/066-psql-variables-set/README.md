
# 066 — \set: psql's Own Variables

## Concept

psql variables set with \set are substituted as :'name' (quoted) or :name (raw) into later commands.

## Task

Write a small psql script that sets a target table name and a minimum score as variables, then reuses them in two different queries so changing one line re-aims the whole script.

## Starter

```sql
-- In a .sql file run with psql -f:
-- \set min_score 50
-- TODO: SELECTs using :'...' / :min_score substitutions

```

## Hints

- :'name' quotes safely for literals; :name splices raw SQL (e.g. a table name).
- Run it with psql -f script.sql and then again after editing only the \set lines.
- \echo :min_score shows a variable's current value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


