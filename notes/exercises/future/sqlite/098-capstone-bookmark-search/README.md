
# 098 — Capstone: Search with Rank, Tags and Scope

## Concept

Capstone search: one query surface combining FTS5 ranking, tag filtering and folder scoping over the bookmark tree.

## Task

Build the search the whole track has been pointing at: given a text query, an optional tag and an optional folder, return ranked bookmarks with breadcrumbs and highlighted snippets, scoped to the folder's subtree. Test it with queries that exercise each filter alone and all three together.

## Starter

```sql
-- over the capstone schema (97)
-- TODO: MATCH query + bm25 rank + subtree folder filter + tag filter
-- TODO: SELECT title, breadcrumb, snippet, score
```

## Hints

- Start from the FTS matches ranked by weighted bm25 (exercise 66), then join to nodes for folder/tag filters.
- Folder scoping reuses the subtree collection from exercise 86.
- Return breadcrumb (85) and snippet (68) in the result rows — a search page in one query.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


