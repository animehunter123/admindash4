
# 047 — The Org Chart Ladder

## Concept

The same recursive pattern walks any self-referencing hierarchy, e.g. employees and managers.

## Task

From an employees table (id, manager_id, name, salary), list everyone under the CEO with their level, then compute the total salary bill of the CEO's whole organization.

## Starter

```sql
-- employees(id int, manager_id int, name text, salary numeric)
-- WITH RECURSIVE org AS (...)
-- TODO: walk from the CEO, then SUM salaries

```

## Hints

- Anchor on manager_id IS NULL (the CEO).
- Level increments exactly like folder depth did.
- Reuse the finished CTE in a second query for the SUM.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


