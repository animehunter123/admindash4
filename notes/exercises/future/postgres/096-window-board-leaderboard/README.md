
# 096 — Board Leaderboard Windows

## Concept

Combining window aggregates with plain aggregates produces per-group leaderboards with share-of-total stats.

## Task

From the Postgres message board, rank authors by post count this month, showing each author's count, their rank, and their percentage of all posts — windows and GROUP BY cooperating in one query.

## Starter

```sql
-- posts(author_id, created_at), users(id, name)
-- TODO: per-author counts CTE, then rank() and share via SUM() OVER ()
SELECT * FROM posts LIMIT 3;
```

## Hints

- Aggregate first (counts per author), window second — windows see the grouped rows.
- SUM(count) OVER () is the grand total on every row.
- Round the percentage with round(x::numeric, 1).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


