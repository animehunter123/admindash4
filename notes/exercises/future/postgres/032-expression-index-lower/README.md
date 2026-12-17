
# 032 — Indexing lower(email)

## Concept

An expression index indexes a computed value, so queries must use the same expression to match it.

## Task

Users log in with emails in any case: create an index on lower(email), prove a case-insensitive login lookup uses it, and show that a plain email = '...' query does not.

## Starter

```sql
-- users(id int, email text)
-- TODO: CREATE INDEX ON users (lower(email))
-- TODO: EXPLAIN a lower(email) lookup and a plain lookup

```

## Hints

- The query expression must match the index expression textually in spirit: lower(email) = lower($1).
- EXPLAIN (without ANALYZE) is enough to compare plans.
- This pairs naturally with a UNIQUE expression index for case-insensitive emails.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


