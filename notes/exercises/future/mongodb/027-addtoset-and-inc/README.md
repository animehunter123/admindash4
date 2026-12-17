
# 027 — $addToSet and $inc: No Duplicates, Just Counts

## Concept

$addToSet appends only if the value is absent; $inc atomically increments a numeric field.

## Task

Add the tag 'rust' to a bookmark that already has it — with $addToSet, so the array stays honest. Then record three clicks with three separate $inc calls and read back the counter, noting that no read-modify-write race was invited.

## Starter

```javascript
// TODO: updateOne({ _id }, { $addToSet: { tags: 'rust' } })
// TODO: updateOne({ _id }, { $inc: { clickCount: 1 } }) x3
```

## Hints

- $addToSet with $each adds several values, each still deduplicated.
- $inc on a missing field starts from 0 — counters need no initialization ceremony.
- Atomic single-document updates like $inc are Mongo's answer to a whole class of transaction envy.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


