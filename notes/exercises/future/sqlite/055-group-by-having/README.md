
# 055 — HAVING: Filter After the Party

## Concept

GROUP BY with HAVING filters groups after aggregation, unlike WHERE which filters rows before it.

## Task

Which folders hold more than five active bookmarks? Write the query with a WHERE that excludes archived bookmarks before counting and a HAVING that keeps only folders over the threshold — and be able to say why swapping the two clauses breaks it.

## Starter

```sql
-- bookmarks(folder_id, archived)
-- TODO: SELECT folder_id, COUNT(*) ... GROUP BY folder_id HAVING ...;
-- TODO: add a WHERE so archived bookmarks never enter the counts
```

## Hints

- WHERE runs before grouping; HAVING runs after and can reference aggregates like COUNT(*).
- 'Folders with more than 5 bookmarks' is a HAVING-shaped question.
- Combine both: WHERE to drop archived rows first, HAVING to keep busy folders.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


