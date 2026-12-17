
# 093 — DISTINCT ON: Latest per Group

## Concept

SELECT DISTINCT ON (key) ... ORDER BY key, time DESC returns the first row per key — Postgres's idiom for latest-per-group.

## Task

An edits history table logs every change to every bookmark: fetch the single most recent edit per bookmark, with editor and timestamp, in one DISTINCT ON query.

## Starter

```sql
-- edits(id int, node_id int, editor text, edited_at timestamptz, note text)
-- TODO: SELECT DISTINCT ON (node_id) ... ORDER BY node_id, edited_at DESC
SELECT * FROM edits;
```

## Hints

- The DISTINCT ON expressions must match the leading ORDER BY columns.
- edited_at DESC after node_id makes 'first' mean 'latest'.
- Compare with the row_number() approach from earlier — same answer, different flavor.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


