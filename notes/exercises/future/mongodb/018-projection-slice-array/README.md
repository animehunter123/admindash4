
# 018 — Just a Slice of the Tags

## Concept

The $slice projection operator limits how many elements of an array field are returned.

## Task

A preview card shows at most the first two tags of each bookmark. Use a projection with $slice to fetch title plus only the first two tags, then fetch the last tag alone with a negative slice for the '+N more' badge.

## Starter

```javascript
// TODO: projection: { title: 1, tags: { $slice: 2 } }
// TODO: projection: { tags: { $slice: -1 } }
```

## Hints

- $slice lives inside the projection, attached to the array field.
- Negative numbers count from the end of the array.
- Slicing trims the transfer, not the stored document — the full array still lives in the database.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


