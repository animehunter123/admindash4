
# 014 — jsonb_set: Renaming the Potion

## Concept

jsonb_set(target, path, new_value) returns a copy of a JSONB value with one path replaced or created.

## Task

A potion inventory stores JSONB stats: raise every potion's potency to 9 and add a new nested 'safety' rating, updating the stored column in one UPDATE per change.

## Starter

```sql
-- potions(id int, stats jsonb)
-- TODO: UPDATE stats setting potency to 9, then add safety rating
SELECT id, stats FROM potions;
```

## Hints

- jsonb_set's new_value must be jsonb — wrap numbers with to_jsonb(9) or '9'::jsonb.
- The fourth argument create_missing defaults to true.
- Chain two jsonb_set calls or run two UPDATEs; compare which reads better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


