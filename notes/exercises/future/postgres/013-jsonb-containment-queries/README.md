
# 013 — Does the Dragon Contain It?

## Concept

The @> containment operator tests whether one JSONB value contains another, and is GIN-indexable.

## Task

Dragon hoards are stored as JSONB: find every hoard that contains a gold crown and at least 100 gems, expressing both conditions as a single containment test.

## Starter

```sql
-- hoards(loot jsonb) e.g. {"crown": "gold", "gems": 140}
-- TODO: find hoards containing a gold crown and >= 100 gems
SELECT loot FROM hoards;
```

## Hints

- @> checks the right-hand pattern is contained in the left value.
- Containment alone cannot express >=; combine @> with a numeric extraction for gems.
- Extract gems with (loot->>'gems')::int for the comparison.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


