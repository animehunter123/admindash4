
# 082 — Columns That Compute Themselves

## Concept

Generated columns (GENERATED ALWAYS AS (expr) VIRTUAL or STORED) derive values from other columns automatically.

## Task

Every query keeps recomputing lower(title) and the URL's host. Promote both to generated columns — one VIRTUAL, one STORED and indexed — then simplify an earlier search query to use them and compare the query plan for the indexed one.

## Starter

```sql
-- bookmarks(title, url)
-- TODO: add host TEXT GENERATED ALWAYS AS (substr surgery from ex. 59) VIRTUAL
-- TODO: add title_key TEXT GENERATED ALWAYS AS (lower(title)) STORED + index it
```

## Hints

- VIRTUAL computes on read; STORED computes on write and can be indexed.
- Generated columns cannot reference other generated columns or non-deterministic functions.
- A full_name or a lowercase search key are the canonical examples.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


