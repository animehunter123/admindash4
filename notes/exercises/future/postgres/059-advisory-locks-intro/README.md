
# 059 — Advisory Locks: The Polite Queue

## Concept

pg_advisory_lock(key) takes a cooperative application-defined lock unrelated to any table row.

## Task

Guard a pretend 'nightly report' job: session A takes an advisory lock on a chosen key, session B's pg_try_advisory_lock on the same key returns false, and succeeds after A unlocks.

## Starter

```sql
-- Session A: SELECT pg_advisory_lock(4242);
-- Session B: SELECT pg_try_advisory_lock(4242); -- expect false, then true
-- TODO: unlock in A and retry in B

```

## Hints

- Advisory locks only work if every participant plays along — nothing enforces them.
- pg_advisory_unlock releases; session end releases everything.
- The _xact_ variants auto-release at transaction end.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


