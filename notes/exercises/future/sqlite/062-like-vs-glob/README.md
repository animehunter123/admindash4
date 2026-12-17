
# 062 — LIKE It or GLOB It

## Concept

LIKE is case-insensitive for ASCII and uses % and _ wildcards; GLOB is case-sensitive and uses * and ?.

## Task

Title search needs three flavors: a case-insensitive contains search, a case-sensitive pattern match, and finding the one title that literally contains a '%' character. Write all three queries and note which operator and wildcards each needed.

## Starter

```sql
-- bookmarks(title) mixed case, some containing literal '%'
-- TODO: LIKE '%rust%' (any case)
-- TODO: GLOB '*Rust*' (exact case)
-- TODO: find the title containing a literal percent sign
```

## Hints

- Escape a literal % in LIKE with an ESCAPE clause.
- GLOB's character classes [a-z] work like Unix shell patterns.
- Neither LIKE nor GLOB uses an index unless the pattern is a prefix and the column/collation cooperates.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


