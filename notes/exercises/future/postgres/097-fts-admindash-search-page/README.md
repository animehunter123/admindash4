
# 097 — The admindash Search Page Query

## Concept

Combining websearch FTS over a precomputed index table with tree filters reproduces admindash's scoped search in SQL.

## Task

Write the final search query: given a user query string and a scope ('bookmarks' tree, 'administrative' tree, or both), return ranked link results with breadcrumb and highlighted title, restricted to the chosen trees.

## Starter

```sql
-- bookmark_search(node_id, tree, breadcrumb, tags, vec) from earlier
-- TODO: websearch_to_tsquery + @@ + ts_rank, WHERE tree scope, ORDER BY rank
SELECT * FROM bookmark_search LIMIT 3;
```

## Hints

- Scope is just a WHERE on the tree column — IN ('bookmarks','administrative') means both.
- ts_headline on the title makes matches visible in results.
- Empty user input should return no rows, not all rows — guard the tsquery.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


