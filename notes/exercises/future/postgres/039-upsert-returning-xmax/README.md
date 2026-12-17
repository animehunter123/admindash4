
# 039 — Inserted or Updated? Ask xmax

## Concept

RETURNING with (xmax = 0) distinguishes freshly inserted rows from upsert-updated rows.

## Task

Run a settings upsert (key/value) three times — once new, twice changed — and have each statement report whether it inserted or updated, using the xmax trick.

## Starter

```sql
-- settings(key text PRIMARY KEY, value text)
-- TODO: three upserts RETURNING key, (xmax = 0) AS inserted
SELECT * FROM settings;
```

## Hints

- xmax is a system column naming the deleting/updating transaction.
- A brand-new row has xmax = 0; an updated row does not.
- RETURNING can include expressions, not just columns.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


