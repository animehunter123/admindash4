
# 090 — Serializable with a Retry Loop

## Concept

SERIALIZABLE gives the strongest guarantees but aborts some transactions with SQLSTATE 40001, which clients must retry.

## Task

Write the pseudocode-plus-SQL pattern for a balance transfer under SERIALIZABLE: the transaction, the error to catch, and a retry loop (in SQL comments or a DO block sketch) that re-runs the whole unit of work, never just the failed statement.

## Starter

```sql
-- accounts(id int, balance numeric)
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- TODO: transfer statements; COMMIT;
-- TODO: comment/DO sketch: catch 40001, rollback, retry whole txn up to N times

```

## Hints

- Retry must re-run from BEGIN — the snapshot is gone after abort.
- Cap retries and add a tiny backoff in real clients.
- 40001 is serialization_failure; 40P01 is its deadlock cousin.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


