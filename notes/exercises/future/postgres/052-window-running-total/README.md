
# 052 — The Running Total Piggy Bank

## Concept

SUM(x) OVER (ORDER BY ...) with the default frame gives a cumulative running total.

## Task

A piggy_bank ledger lists deposits by date: produce the balance after every deposit as a running total, then a second version showing the last-3-deposits moving sum.

## Starter

```sql
-- ledger(id int, on_date date, amount numeric)
-- TODO: running SUM OVER, then a 3-row framed SUM
SELECT * FROM ledger;
```

## Hints

- SUM(amount) OVER (ORDER BY on_date) accumulates by default.
- For the moving sum add ROWS BETWEEN 2 PRECEDING AND CURRENT ROW.
- ROWS frames count rows; RANGE frames count value distance.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


