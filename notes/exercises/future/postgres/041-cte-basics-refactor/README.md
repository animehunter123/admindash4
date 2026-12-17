
# 041 — WITH: Name It, Reuse It

## Concept

A common table expression names a subquery so the main query reads top-down and can reference it once, clearly.

## Task

Rewrite a nested-subquery report (top 3 spenders and their order counts) as a WITH query with two named steps: big_spenders first, then the final SELECT that formats the result.

## Starter

```sql
-- orders(customer text, amount numeric)
-- TODO: WITH big_spenders AS (...), counts AS (...)
-- TODO: final SELECT joining the CTEs
SELECT * FROM orders;
```

## Hints

- CTEs are separated by commas and defined before the main query.
- A later CTE may reference an earlier one.
- The main SELECT reads like it uses ordinary tables.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


