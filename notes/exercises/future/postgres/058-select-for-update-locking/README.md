
# 058 — FOR UPDATE: One Cashier Only

## Concept

SELECT ... FOR UPDATE locks selected rows until the transaction ends, serializing competing updaters.

## Task

Simulate two cashiers selling the last ticket: both transactions SELECT the seat row FOR UPDATE before decrementing stock, and show that the second waits, then sees the updated stock instead of overselling.

## Starter

```sql
-- seats(id int, remaining int)
-- Session A: BEGIN; SELECT ... FOR UPDATE; UPDATE; (hold)
-- Session B: same SELECT FOR UPDATE -- watch it wait
-- TODO: finish both and verify remaining never goes negative

```

## Hints

- The lock is released at COMMIT/ROLLBACK, not at statement end.
- NOWAIT and SKIP LOCKED are the impatient cousins — peek at their docs.
- A CHECK (remaining >= 0) is a good belt to add to these braces.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


