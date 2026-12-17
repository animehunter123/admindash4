
# 018 — Bouncer at the Column Door

## Concept

CHECK constraints reject any row whose check expression evaluates to false.

## Task

A reading-list table keeps getting ratings of 0, 7 and -3, and visit counts below zero. Add CHECK constraints so rating must be between 1 and 5 and visits can never be negative, then try three illegal inserts and watch the bouncer work.

## Starter

```sql
CREATE TABLE reading (
  id INTEGER PRIMARY KEY,
  title TEXT,
  rating INTEGER, -- TODO: CHECK 1..5
  visits INTEGER  -- TODO: CHECK never negative
);
```

## Hints

- CHECK (expression) can sit on the column or as a table-level constraint.
- A CHECK that evaluates to NULL passes — only FALSE is rejected.
- Give constraints names (CONSTRAINT ...) to make error messages readable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


