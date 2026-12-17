
# 054 — Recursion, Warmed Up with Numbers

## Concept

WITH RECURSIVE generates rows by repeatedly applying a step query until it produces nothing new.

## Task

Before trusting recursion on real data, prove you control it: write a recursive CTE that generates the numbers 1 to 10, then modify it to generate a multiplication table row for 7 (7, 14, 21, ... 70). If it never terminates, you have found the bug everyone finds once.

## Starter

```sql
WITH RECURSIVE seq(n) AS (
  -- TODO: anchor: SELECT 1
  -- TODO: UNION ALL step: SELECT n + 1 FROM seq WHERE ...
)
SELECT n FROM seq;
```

## Hints

- The recursive CTE has an anchor member, UNION ALL, and a recursive member that references the CTE itself.
- Always give the recursive step a stopping condition or it runs forever.
- Start with generating 1..10 before pointing the same shape at a tree.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


