
# 027 — Unique Emails and the NULL Loophole

## Concept

UNIQUE treats NULLs as distinct by default, so multiple NULLs pass; NULLS NOT DISTINCT (PG15+) closes the loophole.

## Task

A members table needs unique emails, but guests have NULL email: insert duplicate NULLs to demonstrate the loophole, then fix the constraint so only one NULL-email guest can exist.

## Starter

```sql
-- members(id int, email text UNIQUE)
-- TODO: INSERT two NULL emails, then recreate the constraint strictly
SELECT * FROM members;
```

## Hints

- Standard UNIQUE lets any number of NULLs through.
- Drop and re-add the constraint with NULLS NOT DISTINCT if your version supports it.
- On older versions, a unique index on COALESCE(email, '') is the classic workaround.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


