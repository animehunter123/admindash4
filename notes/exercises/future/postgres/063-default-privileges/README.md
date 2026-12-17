
# 063 — Future Tables, Pre-Granted

## Concept

ALTER DEFAULT PRIVILEGES sets grants applied automatically to objects created later in a schema.

## Task

Set default privileges so every table created from now on in public is instantly SELECT-able by app_read, then create a new table and prove the grant exists without any manual GRANT.

## Starter

```sql
-- TODO: ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_read;
-- TODO: CREATE TABLE surprise(...); check \dp surprise

```

## Hints

- Default privileges apply per creating-role — run the ALTER as the role that will create tables.
- Existing tables are untouched; this is strictly for the future.
- \dp on the new table is the moment of proof.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


