
# 096 — A Settings Table for Site Config

## Concept

A settings/key-value table with typed access via json_extract or per-key rows is SQLite's standard config store pattern.

## Task

admindash-style site settings (theme name, search scopes as a JSON array, navbar position) need a home. Build a settings table keyed by name, store scalar and JSON values side by side with upserts, and read the JSON setting back into rows — the pattern a SQLite-backed admindash would use.

## Starter

```sql
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- TODO: set 'theme' and a JSON 'search_scopes' via upsert
-- TODO: read both back, extracting the JSON array with json_each
```

## Hints

- One row per key with a value TEXT column is simplest; store JSON for structured values.
- Upsert (exercise 8/46) is the natural 'set setting' statement.
- PRAGMA user_version is for schema version only — app settings belong in a table.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


