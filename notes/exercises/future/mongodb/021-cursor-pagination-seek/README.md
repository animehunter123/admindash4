
# 021 — Seek Pagination: No Skipping

## Concept

Filtering on the last seen sort key (_id or a unique field) with $gt pages forward without skip's growing cost.

## Task

Re-implement pagination the seek way: each page queries _id greater than the last id of the previous page, sorted by _id, limited to perPage. Walk three pages through 25 seeded bookmarks collecting ids, and assert none repeat and none are missing.

## Starter

```javascript
async function nextPage(col, lastId, perPage) {
  // TODO: find(lastId ? { _id: { $gt: lastId } } : {}).sort({ _id: 1 }).limit(perPage)
}
```

## Hints

- ObjectIds sort by creation time, which makes _id a natural seek key for insert-ordered feeds.
- The client carries lastId between calls — the server stays stateless.
- Ties in a non-unique sort key break this pattern; unique keys (or key+_id pairs) are the fix.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


