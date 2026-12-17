
# 019 — SQL Gets Its Own Room

## Concept

sqlx::query_file! loads the SQL from a separate .sql file at compile time, keeping long queries out of Rust strings.

## Task

The future search query for admindash has outgrown a string literal and demands its own room. Move a multi-line bookmark search into queries/search_bookmarks.sql, load it with query_file!, and fetch matching bookmarks by a search term argument.

## Starter

```rust
-- queries/search_bookmarks.sql
-- TODO: the SELECT lives here now
// main code: let rows = sqlx::query_file!(...);
```

## Hints

- The path is relative to the crate root, not to the .rs file.
- Bind arguments are passed to query_file! after the path, in placeholder order.
- Editing the .sql file is enough to make cargo re-check the query on the next build.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


