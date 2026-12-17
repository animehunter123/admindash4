
# 087 — Importing admindash4.json Wholesale

## Concept

A whole JSON document can land in one jsonb row, then be shredded into relational tables with jsonb functions.

## Task

Stage admindash's data file as a single jsonb document (paste a small sample), then extract its users into the users table and its site settings into key/value rows using jsonb_array_elements and ->> extraction.

## Starter

```sql
-- staging(doc jsonb) with one sample document row
-- TODO: INSERT INTO users SELECT ... FROM jsonb_array_elements(doc->'users')
-- TODO: settings via jsonb_each(doc->'site')

```

## Hints

- jsonb_array_elements turns a JSON array into a set of jsonb rows.
- jsonb_each turns an object into (key, value) rows.
- Shred with (elem->>'email') style extraction and casts per column.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


