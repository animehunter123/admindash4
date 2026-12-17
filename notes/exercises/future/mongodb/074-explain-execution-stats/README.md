
# 074 — explain(): The Truth Serum

## Concept

explain('executionStats') reveals the winning plan, indexes used, documents examined versus returned — the performance truth serum.

## Task

A folder query feels slow. Run it under explain('executionStats') before and after adding an index on folder, and record the stage name and the examined-versus-returned counts both times — the before/after pair is your evidence the index helped.

## Starter

```javascript
// TODO: find({ folder: 'Work' }).explain('executionStats') before any index
// TODO: createIndex({ folder: 1 }); explain again
// TODO: record stage, totalDocsExamined, nReturned both times
```

## Hints

- A COLLSCAN stage means no index was used; IXSCAN plus FETCH is the healthy shape.
- The smoking gun ratio is totalDocsExamined vs nReturned — close together is good.
- explain hangs off a find: db.bookmarks.find(...).explain('executionStats').

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


