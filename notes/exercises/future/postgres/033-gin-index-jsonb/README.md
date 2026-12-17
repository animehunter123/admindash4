
# 033 — GIN for the Hoard

## Concept

A GIN index on a JSONB column accelerates @> containment and key-existence queries.

## Task

Return to the dragon hoards: add a GIN index on loot, rerun the gold-crown containment query under EXPLAIN ANALYZE, and compare the plan and timing with the pre-index run.

## Starter

```sql
-- hoards(loot jsonb), populated earlier
-- TODO: EXPLAIN ANALYZE the @> query, CREATE GIN INDEX, repeat
SELECT loot FROM hoards;
```

## Hints

- CREATE INDEX ... ON hoards USING gin (loot).
- GIN shines on @>, ?, ?| and ?& queries.
- On tiny tables the planner may still seq-scan; add bulk rows if needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


