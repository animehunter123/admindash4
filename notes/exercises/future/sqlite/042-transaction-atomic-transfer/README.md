
# 042 — Two Wallets, One Transaction

## Concept

A transaction makes a multi-statement change atomic: every statement commits or none do.

## Task

Moving loyalty points between two wallets takes two UPDATEs; crashing between them invents or destroys points. Wrap a 30-point transfer in a transaction, verify both balances, then repeat with a deliberate failure before commit and show neither balance moved.

## Starter

```sql
CREATE TABLE wallets (id INTEGER PRIMARY KEY, owner TEXT, points INTEGER NOT NULL);
-- TODO: BEGIN; move 30 points from wallet 1 to wallet 2; COMMIT;
-- TODO: repeat with a forced failure and ROLLBACK
```

## Hints

- Do the debit and credit inside the same BEGIN...COMMIT block.
- Deliberately cause an error mid-transaction and inspect both balances after ROLLBACK.
- Test the invariant: total points before equals total points after, success or failure.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


