
# 021 — Deadline Maths with Intervals

## Concept

Adding an interval to a timestamptz does calendar-aware date arithmetic; age() measures the gap between two instants.

## Task

For a library loans table, compute each loan's due date (borrowed_at + 21 days), flag loans overdue right now, and report how long each overdue loan has been late using age().

## Starter

```sql
-- loans(id int, borrowed_at timestamptz)
-- TODO: SELECT due date, overdue flag, and lateness
SELECT * FROM loans;
```

## Hints

- borrowed_at + interval '21 days' gives the due instant.
- Overdue means due date < now().
- age(now(), due) returns a human-friendly interval.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


