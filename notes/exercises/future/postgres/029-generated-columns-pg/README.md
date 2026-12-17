
# 029 — Generated: Full Name, Free Maths

## Concept

GENERATED ALWAYS AS (...) STORED computes a column from other columns and keeps it updated automatically.

## Task

A products table stores price and quantity: add a generated line_total column and a generated lowercase search_name, then show that inserts compute them and direct writes to them are refused.

## Starter

```sql
-- products(id int, name text, price numeric, qty int)
-- TODO: ALTER TABLE ADD generated columns
-- TODO: INSERT and SELECT; attempt one forbidden UPDATE

```

## Hints

- Syntax: line_total numeric GENERATED ALWAYS AS (price * qty) STORED.
- Generated columns can only reference their own row.
- lower(name) works for the search_name expression.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


