
# 072 — Promote a JSON Field to a Real Column

## Concept

A generated column can extract a JSON field (json_extract) and be indexed, turning blob data into a fast queryable column.

## Task

Filtering events by the JSON user field scans every blob. Add a STORED generated column that extracts the user from the JSON, index it, and show the per-user query plan change from scanning blobs to searching an index.

## Starter

```sql
-- events(id, data)
-- TODO: ALTER TABLE events ADD COLUMN user_name TEXT GENERATED ALWAYS AS (...) STORED;
-- TODO: CREATE INDEX on the generated column; plan a lookup
```

## Hints

- GENERATED ALWAYS AS (json_extract(data, '$.user')) STORED materializes the value.
- Index the generated column like any other column.
- This is the bridge pattern: keep flexible JSON, promote hot fields to real columns.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


