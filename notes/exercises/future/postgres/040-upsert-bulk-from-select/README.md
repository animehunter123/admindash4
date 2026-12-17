
# 040 — Bulk Upsert from Another Table

## Concept

INSERT INTO ... SELECT ... ON CONFLICT merges a whole staging table in one set-based statement.

## Task

A staging_import table holds tonight's price list: merge it into products so new products insert, existing ones take the staged price and a fresh updated_at, all in one statement.

## Starter

```sql
-- products(sku text PRIMARY KEY, price numeric, updated_at timestamptz)
-- staging_import(sku text, price numeric)
-- TODO: one INSERT SELECT ON CONFLICT merge
SELECT * FROM products;
```

## Hints

- The SELECT feeds rows; ON CONFLICT still keys off products' primary key.
- Set updated_at = now() in the DO UPDATE clause.
- Count rows before/after to verify the merge, not row-by-row loops.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


