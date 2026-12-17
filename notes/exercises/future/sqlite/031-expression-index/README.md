
# 031 — Index by Expression, Not by Hope

## Concept

CREATE INDEX on an expression like lower(title) lets case-insensitive searches use an index.

## Task

Users search bookmark titles in whatever case they feel like, and every search scans the table. Create an expression index on lower(title) and show a case-insensitive title lookup using it in the query plan.

## Starter

```sql
-- bookmarks(id, title)
-- TODO: CREATE INDEX ... ON bookmarks(lower(title));
-- TODO: SELECT WHERE lower(title) = 'rust book';
```

## Hints

- The expression in the query must match the index expression exactly.
- Test with a mixed-case title and a lower() filter.
- Expression indexes also work for json_extract(...) — remember that for exercise 72.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


