
# 086 — Run the Migration Twice

## Concept

Idempotent migration: updateOne with upsert keyed by a natural key (url) makes re-running the import a no-op.

## Task

Migrations get re-run — by accidents, by CI, by you at 2am. Rebuild the bookmark insert step as bulk upserts keyed by URL with $setOnInsert for creation fields, run the migration twice, and prove the second run inserted nothing and duplicated nothing.

## Starter

```javascript
// TODO: bulkWrite of updateOne upserts keyed by url for all clean docs
// TODO: run the whole migration twice; capture counts both times
```

## Hints

- filter { url: doc.url }, update { $set: {...}, $setOnInsert: { createdAt } }, upsert: true is the shape.
- Bulk it with bulkWrite (exercise 79) so the re-run is one round trip.
- Compare matchedCount vs upsertedCount between run one and run two.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


