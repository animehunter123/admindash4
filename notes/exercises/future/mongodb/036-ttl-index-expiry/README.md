
# 036 — TTL Index: Documents That Self-Destruct

## Concept

A TTL index on a date field with expireAfterSeconds deletes documents automatically once they age out.

## Task

Model login sessions as documents with a createdAt date, guarded by a TTL index expiring them after 3600 seconds. Insert one session backdated two hours and explain — in a comment, since nobody waits an hour — why it will vanish without any delete call, and roughly when the reaper runs.

## Starter

```javascript
// TODO: sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 })
// TODO: insert a session with createdAt two hours ago + explanatory comment
```

## Hints

- TTL deletion is performed by a background thread that wakes about once a minute — expiry is eventual, not punctual.
- Only date fields (or arrays of dates, earliest wins) can carry a TTL index.
- Backdating the document is how you test TTL behavior without a time machine.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


