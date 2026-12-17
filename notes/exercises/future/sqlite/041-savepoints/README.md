
# 041 — Savepoints: Undo, But Only a Bit

## Concept

SAVEPOINT and RELEASE / ROLLBACK TO create named partial-rollback points inside one transaction.

## Task

A batch import should keep the good rows even when step two goes sideways. Inside one transaction, insert bookmark A, set a savepoint, insert bookmark B, roll back to the savepoint, insert bookmark C instead, and commit — then show the table holds A and C but not B.

## Starter

```sql
BEGIN;
INSERT INTO bookmarks (url, title) VALUES ('https://a.dev', 'A');
-- TODO: SAVEPOINT step2; insert B; ROLLBACK TO step2;
-- TODO: insert C; COMMIT; then SELECT all
```

## Hints

- SAVEPOINT name; starts one; RELEASE name; merges it; ROLLBACK TO name; undoes back to it but keeps the transaction open.
- Savepoints nest, unlike BEGIN which cannot nest at all.
- A failed step inside a batch import is the classic use case.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


