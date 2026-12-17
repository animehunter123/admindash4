
# 025 — CHECK: No Negative Cookies

## Concept

CHECK constraints reject rows violating a boolean expression, at insert and update time.

## Task

A cookie_jars table tracks cookies_eaten: add CHECK constraints so the count can never go below 0 or above the jar's capacity column, then deliberately attempt two illegal updates and capture the errors.

## Starter

```sql
-- cookie_jars(id int, capacity int, cookies_eaten int)
-- TODO: ALTER TABLE ADD CHECK constraints
-- TODO: try the illegal UPDATEs and note the errors

```

## Hints

- A CHECK can reference two columns of the same row.
- Name constraints with CONSTRAINT name CHECK (...) for readable errors.
- A CHECK passes when the expression is true OR null — remember that trap.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


