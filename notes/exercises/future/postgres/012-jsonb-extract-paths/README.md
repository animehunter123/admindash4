
# 012 — Treasure Hunt with #>

## Concept

The #> and #>> operators extract a nested JSONB value (as jsonb or text) by an array path.

## Task

Each spellbook row stores a JSONB tome like {"author": {"name": "..."}}: extract every author's name as plain text, plus the whole author object as JSONB, using path extraction.

## Starter

```sql
-- spellbooks(tome jsonb)
-- TODO: extract tome author's name as text and as jsonb
SELECT tome FROM spellbooks;
```

## Hints

- #>> returns text; #> returns jsonb.
- The path is an array literal like '{author,name}'.
- Try both operators side by side to see the type difference.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


