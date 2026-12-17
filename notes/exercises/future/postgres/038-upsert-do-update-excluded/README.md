
# 038 — EXCLUDED: The Newcomer's Values

## Concept

ON CONFLICT DO UPDATE SET uses the special EXCLUDED pseudo-row to reference the would-be-inserted values.

## Task

A high_scores table keyed by player should keep the best score ever: upsert new attempts so a row updates only when the incoming score beats the stored one.

## Starter

```sql
-- high_scores(player text PRIMARY KEY, score int)
-- TODO: INSERT ... ON CONFLICT (player) DO UPDATE ...
SELECT * FROM high_scores;
```

## Hints

- EXCLUDED.score is the incoming attempt; high_scores.score is the stored one.
- Add WHERE to the DO UPDATE so worse scores change nothing.
- GREATEST(stored, excluded) is another way to phrase 'keep the best'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


