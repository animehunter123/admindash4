
# 099 — Deployment Roles, Final Wiring

## Concept

Production wiring = a migrator role owning DDL, an app role with runtime-only privileges, and default privileges bridging them.

## Task

Wire the admindash deployment properly: migrator owns the schema and runs DDL, admindash_app gets only the runtime grants (including on future tables via default privileges), and prove the app role can serve the search query but cannot DROP or ALTER anything.

## Starter

```sql
-- TODO: CREATE ROLE migrator / admindash_app; ALTER DEFAULT PRIVILEGES FOR ROLE migrator ...
-- TODO: GRANT runtime privileges; SET ROLE admindash_app; try SELECT (pass) and DROP (fail)

```

## Hints

- Default privileges must be declared FOR ROLE migrator — the creator is what matters.
- Sequences need USAGE/SELECT grants too, or inserts with defaults fail mysteriously.
- Verify negatively: the failed DROP is a required deliverable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


