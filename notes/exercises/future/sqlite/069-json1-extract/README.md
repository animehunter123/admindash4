
# 069 — Digging Values out of JSON

## Concept

json_extract(data, '$.path') reads values out of a JSON document stored in a TEXT column.

## Task

An events table stores JSON blobs because the schema kept changing. Pull the user name, the first tag and the nested visits count out of the JSON with json_extract, then filter rows by an extracted value in WHERE.

## Starter

```sql
CREATE TABLE events (id INTEGER PRIMARY KEY, data TEXT);
INSERT INTO events (data) VALUES ('{"user":"ada","tags":["rust","sql"],"meta":{"visits":3}}');
-- TODO: extract user, first tag, and meta.visits
```

## Hints

- Paths start with $ and use .key and [index] steps.
- json_extract returns SQL values: numbers stay numbers, objects come back as JSON text.
- A missing path returns NULL — pair with COALESCE for display.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


