
# 071 — Only the Temporary Ones Expire

## Concept

A partial TTL or filtered expiry: expireAfterSeconds on a date field combined with a partialFilterExpression limits TTL to matching documents.

## Task

Not every share link should expire — only the temporary ones. Build a TTL index restricted by a partial filter so expired permanent links survive untouched, seed both kinds with past expiry dates, and verify only the temporary ones vanish.

## Starter

```javascript
// shareLinks gain: { temporary: Boolean }
// TODO: TTL index on expiresAt with partialFilterExpression { temporary: true }
// TODO: two expired links — one temporary, one not; check who survives
```

## Hints

- partialFilterExpression goes in the same createIndex options as expireAfterSeconds.
- Only documents matching the filter are candidates for expiry — permanent shares survive by not matching.
- A classic shape: { temporary: true } as the filter, expiresAt as the clock.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


