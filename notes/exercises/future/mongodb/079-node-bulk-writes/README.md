
# 079 — Five Hundred Operations, One Trip

## Concept

bulkWrite executes mixed insert/update/delete operations in one round trip, ordered or unordered.

## Task

The nightly import does 500 mixed operations one painful round trip at a time. Rewrite it as a single bulkWrite mixing inserts, an update and a delete, run it unordered, and report the per-type counts from the result object.

## Starter

```javascript
// TODO: bulkWrite([ insertOne x2, updateOne, deleteOne ], { ordered: false })
// TODO: print the per-type counts from the result
```

## Hints

- Operations are objects like { insertOne: { document } } and { updateOne: { filter, update, upsert } }.
- ordered: false keeps going after a failure; ordered: true stops at the first error.
- The result reports insertedCount/matchedCount/modifiedCount/deletedCount per type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


