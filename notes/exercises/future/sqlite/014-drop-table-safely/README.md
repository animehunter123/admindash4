
# 014 — Demolition, But Make It Safe

## Concept

DROP TABLE IF EXISTS removes a table and never errors when it is already gone.

## Task

A scratch import table called staging_links sometimes exists and sometimes does not, depending on how the last import died. Write a cleanup script that drops it when present, stays silent when absent, and lists the remaining tables so you can prove nothing else was demolished.

## Starter

```sql
-- cleanup.sql
-- TODO: drop staging_links only if it exists
-- TODO: list remaining tables (.tables or sqlite_master)

```

## Hints

- The IF EXISTS guard mirrors the CREATE guard from exercise 11.
- Query sqlite_master to audit what tables remain.
- DROP TABLE also drops the table's indexes and triggers — views referencing it will break later, at query time.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


