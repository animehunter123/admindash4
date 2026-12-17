
# 088 — Stage the JSON, Shred the JSON

## Concept

Importing a JSON file into SQLite starts by staging the raw text, then shredding it with json_each/json_tree into rows.

## Task

A bookmarks.json export (an array of objects with title, url and tags) needs to become rows. Stage the file's raw text into a one-column table using readfile(), then shred the array with json_each and json_extract into a preview SELECT of title/url pairs before committing to any real schema.

## Starter

```sql
CREATE TABLE staging (doc TEXT);
-- CLI: .import will not do raw text cleanly — investigate readfile()
-- INSERT INTO staging VALUES (readfile('bookmarks.json'));
-- TODO: SELECT json_extract(value, '$.title') FROM staging, json_each(doc);
```

## Hints

- Read the file into a staging table from the CLI (a single TEXT column) or via readfile() in SQL.
- json_each over the top-level array gives one row per bookmark object; json_extract pulls each field.
- Keep the raw staging table around until the migration is verified — it is your undo button.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


