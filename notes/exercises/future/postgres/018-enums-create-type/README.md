
# 018 — Ticket Status, Enum Style

## Concept

CREATE TYPE ... AS ENUM defines an ordered set of allowed labels stored efficiently as a custom type.

## Task

Define a ticket_status enum (open, triaged, in_progress, resolved, closed), use it for a support_tickets column, insert tickets, and list them sorted by workflow order rather than alphabetically.

## Starter

```sql
-- TODO: CREATE TYPE ticket_status AS ENUM (...)
-- TODO: CREATE TABLE support_tickets(id int, status ticket_status)
-- TODO: INSERT and SELECT ordered by status

```

## Hints

- Enum values sort by their declaration order, not A-Z.
- Inserting a label outside the enum raises an error — try one on purpose.
- Cast a text value with 'open'::ticket_status when needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


