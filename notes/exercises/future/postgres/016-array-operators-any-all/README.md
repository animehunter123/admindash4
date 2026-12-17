
# 016 — ANY Snack Will Do

## Concept

= ANY(array) tests membership; @> and && test array containment and overlap.

## Task

From the lunchboxes table, find boxes containing 'cheese' anywhere, boxes containing both 'cheese' and 'grapes', and boxes sharing at least one snack with a VIP box.

## Starter

```sql
-- lunchboxes(id int, snacks text[])
-- TODO: three SELECTs using ANY, @> and &&
SELECT * FROM lunchboxes;
```

## Hints

- 'cheese' = ANY(snacks) scans the array for a match.
- @> means 'contains all of' for arrays too.
- && is true when two arrays overlap by even one element.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


