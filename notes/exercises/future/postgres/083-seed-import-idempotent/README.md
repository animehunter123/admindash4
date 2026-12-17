
# 083 — Idempotent Seed Imports

## Concept

Seeds built from INSERT ... ON CONFLICT DO NOTHING/UPDATE can be re-run safely any number of times.

## Task

Write admindash's seed script for Postgres: default admin user, the two trees' root folders and a handful of #example links, all upserted by natural keys so running the script twice changes nothing the second time (prove it with counts).

## Starter

```sql
-- seed.sql -- run me twice!
-- TODO: upserts for users(email), nodes(tree,parent,title natural key), example links
-- TODO: SELECT counts after run 1 and run 2

```

## Hints

- Natural keys need UNIQUE constraints for ON CONFLICT to aim at.
- DO NOTHING suits immutable seeds; DO UPDATE suits seeds that should refresh.
- Idempotent seeds are how migrations and demos stop fearing re-runs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


