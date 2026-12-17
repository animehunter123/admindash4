
# 015 — Arrays in a Lunchbox

## Concept

Postgres arrays are typed columns like text[]; elements are read with 1-based subscripts and array literals.

## Task

Create a lunchboxes table with a text[] snacks column, pack three lunchboxes, then show the first snack in each box and only the boxes whose second snack is 'apple'.

## Starter

```sql
-- TODO: CREATE TABLE lunchboxes(id int, snacks text[])
-- TODO: INSERT three rows, then two SELECTs

```

## Hints

- Array literals look like ARRAY['a','b'] or '{a,b}'.
- snacks[1] is the first element — Postgres arrays start at 1.
- Filter with snacks[2] = 'apple' in the WHERE clause.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


