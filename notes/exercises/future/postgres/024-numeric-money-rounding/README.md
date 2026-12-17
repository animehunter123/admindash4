
# 024 — Money Without Float Regret

## Concept

numeric(p,s) stores exact decimals; float types accumulate rounding error and are wrong for money.

## Task

Create an invoices table with numeric(10,2) amounts, add a 7.5% tax column computed per invoice, and show the grand total rounded once at the end versus rounded per row — then explain the difference in a comment.

## Starter

```sql
-- TODO: CREATE TABLE invoices(id int, amount numeric(10,2))
-- TODO: INSERT amounts, SELECT per-row tax and two totals

```

## Hints

- round(x, 2) rounds a numeric to 2 places.
- SUM first, round once, for the accountant-approved total.
- Try the same maths with a float8 column to watch the cents drift.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


