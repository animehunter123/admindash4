
# 090 — Verify Before You Trust

## Concept

Migration verification compares counts and spot-checks between source JSON and target tables before the staging data is dropped.

## Task

Trust, but verify: before deleting the staging table, write the audit queries — total counts on both sides, per-folder counts, and a mismatch query that must return zero rows. Deliberately corrupt one target row, watch the audit catch it, fix it, and only then drop the staging table.

## Starter

```sql
-- TODO: expected = json_array_length(staged doc)
-- TODO: actual = COUNT(*) of link nodes
-- TODO: mismatch query: source titles NOT IN (SELECT title FROM nodes WHERE kind='link')
```

## Hints

- json_array_length on the staged doc gives the expected bookmark count.
- Compare per-folder counts and a checksum-style aggregate (e.g. SUM(LENGTH(url))) both sides.
- Keep a mismatches query that lists source titles with no target row — it should return empty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


