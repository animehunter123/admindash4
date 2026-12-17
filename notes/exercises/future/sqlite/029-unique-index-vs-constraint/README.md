
# 029 — Unique Index, Second Opinion

## Concept

CREATE UNIQUE INDEX enforces uniqueness like a UNIQUE constraint and can cover expressions or column combinations.

## Task

Two users must never share an email address, but the users table already exists and cannot be rebuilt this sprint. Add a unique index on email after the fact, try the duplicate insert, and then explain in a comment how this differs from declaring UNIQUE in CREATE TABLE.

## Starter

```sql
-- users(id, email, name) already exists
-- TODO: add a UNIQUE INDEX on email
-- TODO: attempt a duplicate email insert
```

## Hints

- A unique index fails to build if duplicates already exist — dedupe first.
- Functionally the enforcement is the same; the index is just created separately.
- Unique indexes can also be partial or expression-based, which column constraints cannot.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


