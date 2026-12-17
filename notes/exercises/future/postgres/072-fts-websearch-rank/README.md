
# 072 — websearch and ts_rank

## Concept

websearch_to_tsquery() parses Google-style user input safely; ts_rank() orders matches by relevance.

## Task

Build the search admindash deserves: take a user-style query string like 'rust web -beginner', convert it with websearch_to_tsquery, and return matching posts best-first with their rank.

## Starter

```sql
-- posts(id int, title text, body text)
-- TODO: websearch_to_tsquery('english', 'rust web -beginner')
-- TODO: ORDER BY ts_rank(vector, query) DESC

```

## Hints

- The minus sign means NOT in websearch syntax — no manual tsquery escaping needed.
- Compute the tsvector once in a CTE and reuse it for match and rank.
- ts_rank rewards term frequency and proximity loosely — good enough for ranking.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


