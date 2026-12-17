
# 097 — Capstone: The Whole Bookmark Store Schema

## Concept

Capstone schema design: combine folders tree, bookmarks, tags, settings and FTS into one coherent database file.

## Task

Assemble everything: write one schema file for a complete local bookmark store — the recursive nodes tree, tags with their junction, a settings table, and an external-content FTS index with sync triggers. Apply it to a fresh file, seed a realistic little tree, and run one query of each kind (tree listing, tag filter, full-text search) against it.

## Starter

```sql
-- schema.sql — the whole local bookmark store
-- TODO: nodes, tags, bookmark_tags, settings
-- TODO: FTS external-content table + sync triggers
-- TODO: seed a realistic mini tree
```

## Hints

- Reuse your proven pieces: nodes tree (83), tags junction (26), settings (96), external-content FTS (67).
- Write the schema as one idempotent .sql file (guards from exercise 11) so it can be rebuilt anytime.
- Seed it with a small but realistic tree, not lorem ipsum.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


