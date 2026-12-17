
# 037 — ON CONFLICT DO NOTHING

## Concept

INSERT ... ON CONFLICT DO NOTHING skips rows that would violate a unique constraint instead of erroring.

## Task

Import a guest list with duplicate emails into a unique-email table using a single bulk INSERT that calmly skips duplicates, then report how many rows actually landed.

## Starter

```sql
-- guests(email text UNIQUE, name text)
-- TODO: one INSERT of 5 rows (2 duplicate emails) ON CONFLICT DO NOTHING
SELECT count(*) FROM guests;
```

## Hints

- The conflict target can be omitted when DO NOTHING is the plan.
- GET DIAGNOSTICS or the command tag tells you inserted vs skipped.
- Compare with the same INSERT without ON CONFLICT — it errors and inserts nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


