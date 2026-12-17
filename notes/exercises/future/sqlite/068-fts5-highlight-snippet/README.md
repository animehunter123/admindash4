
# 068 — Snippets with the Good Bit Bolded

## Concept

highlight() and snippet() mark up matched terms and extract the surrounding passage from FTS5 results.

## Task

Search results that show the whole 4,000-word note are useless; users need the matching passage with the term bolded. Query your FTS table returning a snippet of the body around each match and a highlighted title, the way a real search results page would render them.

## Starter

```sql
-- bookmark_fts populated
-- TODO: SELECT snippet(bookmark_fts, 2, '<b>', '</b>', '...', 10) for a body match
-- TODO: SELECT highlight(...) for the title column
```

## Hints

- highlight(table, column_index, '<b>', '</b>') wraps matches in your markers.
- snippet(table, column_index, '<b>', '</b>', '…', 12) returns a window of about that many tokens around the match.
- Column indexes are positional within the FTS table definition, starting at 0.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


