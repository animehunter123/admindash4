
# 056 — Read Committed Surprises

## Concept

Under Read Committed each statement sees a fresh snapshot, so non-repeatable reads can happen mid-transaction.

## Task

With two psql sessions, reproduce a non-repeatable read: session A reads a price twice while session B changes and commits it between the reads. Note both values A sees.

## Starter

```sql
-- Session A: BEGIN; SELECT price ... (pause) ... SELECT price; COMMIT;
-- Session B: UPDATE the price and COMMIT between A's reads
-- TODO: run it and record what A observed

```

## Hints

- Keep A's transaction open across B's commit — that is the whole setup.
- Read Committed is the default; check with SHOW transaction_isolation.
- If sessions are awkward, two terminals or two psql tabs both work.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


