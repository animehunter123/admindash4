
# 055 — Savepoints: Undo Pockets

## Concept

SAVEPOINT marks a spot inside a transaction; ROLLBACK TO SAVEPOINT undoes later work without aborting everything.

## Task

In one transaction, insert a hero row, set a savepoint, insert a regrettable sidekick row, roll back to the savepoint, insert a better sidekick, and commit — proving only the regret vanished.

## Starter

```sql
-- party(name text)
BEGIN;
-- TODO: INSERT hero, SAVEPOINT, INSERT regret, ROLLBACK TO, INSERT, COMMIT
SELECT * FROM party;
```

## Hints

- ROLLBACK TO SAVEPOINT keeps the transaction alive, unlike plain ROLLBACK.
- The savepoint name is yours to choose.
- SELECT inside the transaction to watch each stage.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


