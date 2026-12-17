
# 049 — Top Two per Category

## Concept

row_number() OVER (PARTITION BY x ORDER BY y) numbers rows within each group, enabling top-N-per-group.

## Task

A products table spans many categories: return the two cheapest products in every category, using row_number in a subquery or CTE and filtering outside it.

## Starter

```sql
-- products(id int, category text, name text, price numeric)
-- TODO: number rows per category, keep rn <= 2
SELECT * FROM products;
```

## Hints

- Window functions are computed after WHERE, so the filter on rn needs an outer query.
- PARTITION BY category restarts numbering per category.
- ORDER BY price inside OVER decides who is 'top'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


