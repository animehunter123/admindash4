
# 004 — Batch In, and the Ordered Trap

## Concept

insertMany(docs, { ordered }) inserts a batch; ordered:true (the default) stops at the first failure, ordered:false keeps going.

## Task

Insert five seed bookmarks in one insertMany, then run a second batch containing one document with a duplicate _id in the middle — once with default ordering and once with ordered:false — and count how many of each batch actually landed. Same data, different fates.

## Starter

```javascript
// TODO: insertMany of 5 seeds
// TODO: batch with a duplicate _id in position 3, default options -> count
// TODO: same idea, { ordered: false } -> count
```

## Hints

- Give your seed docs explicit _id values so you can engineer the duplicate precisely.
- The thrown error carries how far the ordered batch got; countDocuments tells the truth afterwards.
- Clean the collection between runs or the experiment contaminates itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


