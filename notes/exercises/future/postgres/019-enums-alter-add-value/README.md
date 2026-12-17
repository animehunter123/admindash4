
# 019 — Adding 'Reopened' Without Tears

## Concept

ALTER TYPE ... ADD VALUE appends an enum label; historically it could not run inside a transaction block.

## Task

The support team demands a 'reopened' status between 'resolved' and 'closed': add it in the right position, prove existing rows are untouched, and show the full ordered label list from the system catalog.

## Starter

```sql
-- ticket_status enum and support_tickets already exist
-- TODO: ALTER TYPE to add 'reopened' BEFORE 'closed'
-- TODO: list all labels in order from pg_enum

```

## Hints

- ADD VALUE supports BEFORE/AFTER an existing label.
- pg_enum joined to pg_type lists labels with their sort order.
- If psql wraps your command in a transaction, run the ALTER on its own.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


