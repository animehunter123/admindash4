
# 063 — Paging Without the Déjà Vu

## Concept

Keyset pagination (WHERE id > last_seen ORDER BY id LIMIT n) pages stably without OFFSET's drift and cost.

## Task

The bookmark list pages 10 at a time and users report seeing the same bookmark twice when new ones arrive mid-scroll. Implement both OFFSET paging and keyset paging, insert a row between fetching page 1 and page 2 of each, and show which approach repeats a row.

## Starter

```sql
-- bookmarks(id, title) 25 rows
-- TODO: page 1 and 2 with LIMIT/OFFSET
-- TODO: page 1 and 2 with WHERE id > ? keyset style
```

## Hints

- OFFSET re-reads and discards rows every page; the keyset cursor jumps straight in via the index.
- The cursor column must be unique and ordered — id or (created_at, id) pairs work.
- Simulate inserts between pages to watch OFFSET duplicate/skip a row while keyset does not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


