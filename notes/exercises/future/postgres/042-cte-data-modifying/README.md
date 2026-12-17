
# 042 — The CTE That Moves Rows

## Concept

Data-modifying CTEs run INSERT/UPDATE/DELETE inside WITH and can RETURNING rows into the main query.

## Task

Archive old orders: in ONE statement, delete orders older than a year while inserting them into orders_archive, and return the count of moved rows from the main SELECT.

## Starter

```sql
-- orders(id int, placed_at timestamptz), orders_archive(same shape)
-- WITH moved AS (DELETE ... RETURNING *)
-- TODO: INSERT INTO archive SELECT from moved; final count

```

## Hints

- DELETE ... RETURNING * inside the CTE hands the rows onward.
- The main query can be the INSERT INTO ... SELECT.
- All CTE steps see the same snapshot — they cannot see each other's changes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


