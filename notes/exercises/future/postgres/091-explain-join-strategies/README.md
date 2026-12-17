
# 091 — Hash, Merge, Nested Loop

## Concept

The planner picks join strategies by table sizes and indexes; EXPLAIN reveals which and why.

## Task

Join the nodes and users-scale tables at two very different sizes: capture plans showing at least two different join strategies across your experiments (grow a table, add/remove an index) and annotate what flipped the planner's choice.

## Starter

```sql
-- small_table / big_table with a join key
-- TODO: EXPLAIN ANALYZE the join at size A, grow/index, EXPLAIN again
SELECT 1;
```

## Hints

- enable_seqscan=off is a lab tool for provoking plans — not a production fix.
- Nested loop loves an index on the inner side; hash join loves big unsorted inputs.
- ANALYZE after bulk loads or the planner is guessing blind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


