
# 056 — Subqueries and the Empty Folder

## Concept

A scalar subquery returns one value usable anywhere a value goes; EXISTS tests for any matching row.

## Task

Two questions, two subquery shapes: find the folder(s) tied for the most bookmarks using a scalar MAX subquery, and find folders containing zero bookmarks using NOT EXISTS. Run both and check the empty-folder list against a LEFT JOIN count if you want a second opinion.

## Starter

```sql
-- folders(id, name), bookmarks(folder_id, ...)
-- TODO: folders whose bookmark count equals the max count (scalar subquery)
-- TODO: folders with no bookmarks at all (NOT EXISTS)
```

## Hints

- (SELECT MAX(...)) inside a SELECT list is a scalar subquery.
- EXISTS stops at the first match, which suits 'has at least one' questions.
- Correlated subqueries reference the outer row and re-run per row — correct, sometimes slow.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


