
# 071 — Explode JSON into Rows

## Concept

json_each() and json_tree() are table-valued functions that explode JSON arrays/objects into rows you can JOIN and aggregate.

## Task

Analytics wants a tag frequency count, but the tags live inside JSON arrays. Explode them into rows with json_each, aggregate to a per-tag count, then take one document through json_tree and list every leaf path and value it contains.

## Starter

```sql
-- events(data) with tags arrays of varying length
-- TODO: SELECT value AS tag, COUNT(*) FROM events, json_each(...) GROUP BY tag;
-- TODO: one json_tree query listing every leaf path
```

## Hints

- FROM events, json_each(events.data, '$.tags') yields one row per tag with a value column.
- json_tree walks the whole document recursively — powerful and noisy; filter by its type/path columns.
- Once exploded to rows, GROUP BY and COUNT work on JSON content like any table.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


