
# 052 — One Schema, Two Dialects

## Concept

SQLite and Postgres differ in types and syntax, so multi-backend apps keep separate migration folders per backend.

## Task

Write the bookmarks-table migration twice — migrations-sqlite/ and migrations-postgres/ — translating INTEGER PRIMARY KEY, boolean defaults and timestamp types honestly between dialects. List three differences you had to handle in comments at the top of the Postgres file.

## Starter

```rust
-- migrations-sqlite/0001_bookmarks.sql
-- TODO
-- migrations-postgres/0001_bookmarks.sql
-- differences: 1) ... 2) ... 3) ...
-- TODO
```

## Hints

- Postgres wants BIGSERIAL or IDENTITY for auto ids; SQLite is happy with INTEGER PRIMARY KEY.
- SQLite has no real boolean or timestamp types — it stores conventions; Postgres enforces them.
- migrate!("./migrations-postgres") takes a path argument when the folder is not the default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


