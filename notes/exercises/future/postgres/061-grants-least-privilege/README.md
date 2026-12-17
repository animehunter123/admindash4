
# 061 — GRANT Only What's Needed

## Concept

GRANT/REVOKE control table, schema and database privileges per role; USAGE on a schema gates everything inside it.

## Task

Wire app_read to SELECT (only) on the bookmarks tables and app_write to SELECT/INSERT/UPDATE but not DELETE, then verify from psql as each role that the forbidden actions fail.

## Starter

```sql
-- TODO: GRANT USAGE ON SCHEMA public; GRANT SELECT ... TO app_read;
-- TODO: GRANT SELECT, INSERT, UPDATE ... TO app_write;
-- TODO: SET ROLE / connect as each and test

```

## Hints

- Without USAGE on the schema, table grants are unreachable.
- SET ROLE lets a superuser test-drive a role in one session.
- \dp tablename shows the current privilege matrix in psql.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


