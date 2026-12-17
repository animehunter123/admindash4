
# 100 — Capstone: admindash on Postgres

## Concept

A complete small schema composes types, constraints, indexes, CTEs, FTS and roles into one coherent design.

## Task

Assemble the whole track into one schema file for a Postgres-backed admindash: users/sessions, nodes trees, posts, kanban boards/columns/cards, tags, search index table, the front-page/search/tree queries, seed data, and app-role grants — runnable top-to-bottom on a fresh database.

## Starter

```sql
-- capstone.sql -- fresh database, run with psql -f
-- Sections: 1 types+tables 2 constraints 3 indexes 4 views/queries
-- 5 seed (idempotent) 6 roles+grants 7 smoke-test SELECTs

```

## Hints

- Order matters: types before tables, tables before indexes, everything before grants.
- Steal shamelessly from your own earlier exercises — that is the point of a capstone.
- End with smoke tests: tree walk, board page, one ranked search, one kanban load.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


