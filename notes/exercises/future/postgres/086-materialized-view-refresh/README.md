
# 086 — Materialized Views and REFRESH

## Concept

A MATERIALIZED VIEW caches a query's result; REFRESH (optionally CONCURRENTLY) recomputes it on demand.

## Task

Turn the tag cloud into a materialized view for a busy homepage: create it, show it serving stale data after new tags arrive, refresh it (concurrently, with the unique index that requires), and show fresh results.

## Starter

```sql
-- tags/node_tags from earlier
-- TODO: CREATE MATERIALIZED VIEW tag_cloud AS ... WITH unique index
-- TODO: add tags, SELECT (stale), REFRESH CONCURRENTLY, SELECT (fresh)

```

## Hints

- CONCURRENTLY needs a UNIQUE index on the materialized view.
- Staleness between refreshes is the trade you are buying speed with.
- Schedule refreshes with cron/pg_cron in real life; here, manual is fine.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


