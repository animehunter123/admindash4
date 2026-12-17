
# 079 — rust, Rust, RUST — One Tag

## Concept

COLLATE NOCASE makes comparisons and UNIQUE checks case-insensitive for a column or a single expression.

## Task

Your tags table has both 'Rust' and 'rust' because uniqueness was case-sensitive. Rebuild the tag name column with NOCASE collation, show that the case-variant duplicate is now rejected, and check what the collation does to ORDER BY on mixed-case names.

## Starter

```sql
-- tags(name TEXT UNIQUE) — 'Rust' and 'rust' both inserted, sadly
-- TODO: rebuild with COLLATE NOCASE on the UNIQUE column
-- TODO: retry inserting the case-variant duplicate
```

## Hints

- Declare it on the column (TEXT COLLATE NOCASE) or append COLLATE NOCASE to one comparison.
- With the column-level collation, a UNIQUE constraint treats 'Rust' and 'rust' as the same value.
- ORDER BY also follows the collation — check your tag list sorting after the change.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


