
# 033 — A Unique Index Stands Guard

## Concept

createIndex({ url: 1 }, { unique: true }) makes the database reject duplicate urls with a duplicate-key error.

## Task

Create a unique index on bookmark urls, then attempt to insert a duplicate and catch the error — print its code (11000, a number every Mongo developer eventually dreams about). Finally, list the collection's indexes to see the guard on duty.

## Starter

```javascript
// TODO: createIndex({ url: 1 }, { unique: true })
// TODO: duplicate insert in try/catch, print err.code
// TODO: getIndexes()
```

## Hints

- Building a unique index over data that ALREADY has duplicates fails — clean first, guard second.
- The driver's error for a duplicate key carries code 11000.
- In the driver, collection.indexes() or getIndexes lists what exists, including the default _id index.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


