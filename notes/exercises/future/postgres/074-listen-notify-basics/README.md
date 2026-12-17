
# 074 — LISTEN/NOTIFY: Postgres Shouts

## Concept

NOTIFY sends a lightweight event on a channel at commit; sessions LISTENing on that channel receive it asynchronously.

## Task

In two psql sessions, have one LISTEN for 'bookmarks_changed' while the other sends notifications inside and outside a transaction, recording exactly when each notification arrives.

## Starter

```sql
-- Session A: LISTEN bookmarks_changed;
-- Session B: NOTIFY bookmarks_changed; BEGIN; NOTIFY ...; COMMIT;
-- TODO: note arrival timing for both

```

## Hints

- Notifications are delivered at COMMIT, never mid-transaction.
- A rolled-back transaction's NOTIFYs vanish entirely.
- psql prints notifications between commands — press Enter to coax them out.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


