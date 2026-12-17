
# 094 — Deduping with a Self-Join Delete

## Concept

Duplicates can be removed by keeping one row per natural key (MIN(id)) and deleting the rest via a join or IN subquery.

## Task

A botched import doubled every bookmark link (same tree, parent, title, url — different ids): delete the duplicates keeping the lowest id of each set, inside a transaction, verifying counts before commit.

## Starter

```sql
-- nodes with duplicated links
BEGIN;
-- TODO: DELETE duplicates keeping MIN(id) per (tree, parent_id, title, url)
-- TODO: verify counts, then COMMIT

```

## Hints

- A self-join DELETE ... USING with a.id > b.id on equal keys works.
- Or DELETE WHERE id NOT IN (SELECT MIN(id) ... GROUP BY keys).
- Do it in a transaction so a wrong count means ROLLBACK, not regret.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


