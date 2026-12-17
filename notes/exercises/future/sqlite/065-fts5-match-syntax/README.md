
# 065 — MATCH Me If You Can

## Concept

FTS5 MATCH supports phrases in quotes, prefix terms with *, boolean AND/OR/NOT and column filters.

## Task

Put your FTS5 table through its paces: a phrase search for an exact two-word phrase, a prefix search that catches plurals and variants, a search restricted to the title column, and a boolean query combining two terms. Compare each result set with what plain LIKE would have returned.

## Starter

```sql
-- bookmark_fts populated from exercise 64 (add richer rows)
-- TODO: phrase search, prefix search, title-only search, and an OR query
```

## Hints

- '"error handling"' in quotes requires the words adjacent, in order.
- 'data*' matches database, dataframes, datasets — prefix search for half-typed queries.
- 'title: rust' restricts a term to one column.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


