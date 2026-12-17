
# 059 — String Surgery on URLs

## Concept

SQLite string functions: substr, instr, length, replace, trim, upper/lower and || concatenation.

## Task

From bookmark URLs like https://example.com/docs/page, extract just the host name using string functions, then build a display label 'Title (example.com)' for each bookmark with concatenation. No regex, no application code — pure SQL string surgery.

## Starter

```sql
-- bookmarks(url) values like 'https://example.com/docs/page'
-- TODO: extract the host: substr + instr surgery
-- TODO: build a display label: title || ' (' || host || ')'
```

## Hints

- || is SQLite's concatenation operator, not + (which tries arithmetic).
- instr(haystack, needle) returns the position or 0 — perfect for splitting on the first '/'.
- substr is 1-indexed; a negative start counts from the end.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


