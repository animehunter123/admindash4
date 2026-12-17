
# 011 — Building JSONB Souvenirs

## Concept

jsonb_build_object() and jsonb_build_array() construct JSONB values from SQL expressions.

## Task

For a gift-shop table of items, build one JSONB souvenir object per row holding the item name, price and a nested array of its tags, without writing any literal JSON by hand.

## Starter

```sql
-- items(name text, price numeric, tags text[])
-- TODO: SELECT a jsonb object per item
SELECT name FROM items;
```

## Hints

- jsonb_build_object takes alternating keys and values: ('name', name, ...).
- Wrap tags with jsonb_build_array or to_jsonb(tags).
- The result type is jsonb, so -> and @> work on it straight away.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


