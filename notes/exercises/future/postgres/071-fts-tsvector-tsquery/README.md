
# 071 — Full-Text: tsvector Meets tsquery

## Concept

to_tsvector() lexes text into a searchable vector; to_tsquery() builds the query; @@ tests the match.

## Task

A posts table has title and body: find posts matching 'rust AND (axum OR htmx)' with a hand-built tsquery, combining title and body vectors with different weights in the search expression.

## Starter

```sql
-- posts(id int, title text, body text)
-- TODO: SELECT WHERE to_tsvector(...) @@ to_tsquery('rust & (axum | htmx)')
SELECT * FROM posts;
```

## Hints

- & is AND, | is OR, ! is NOT inside tsquery strings.
- setweight(to_tsvector(title), 'A') ranks title hits above body hits.
- 'english' as the config argument enables stemming (running -> run).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


