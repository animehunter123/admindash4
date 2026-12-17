
# 064 — Your First FTS5 Table

## Concept

CREATE VIRTUAL TABLE ... USING fts5(columns) builds a full-text index over text columns.

## Task

Bookmarks deserve real search, not LIKE '%word%' scans. Create an FTS5 virtual table over bookmark title, url and notes, insert a few bookmarks with distinctive words, and run your first MATCH query to find the one about Rust.

## Starter

```sql
-- TODO: CREATE VIRTUAL TABLE bookmark_fts USING fts5(title, url, body);
-- TODO: insert three bookmarks with searchable text
-- TODO: SELECT rowid, title FROM bookmark_fts WHERE bookmark_fts MATCH 'rust';
```

## Hints

- FTS5 tables are created with CREATE VIRTUAL TABLE, not CREATE TABLE.
- Insert into the FTS table just like a normal table — tokenization happens for you.
- The implicit rowid ties FTS rows back to your source data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


