
# 049 — Transactions: Two Documents, One Promise

## Concept

Multi-document transactions run through a ClientSession: startSession, session.withTransaction, passing { session } to each operation.

## Task

Moving a bookmark between trees (delete from one count, add to another — tracked on tree documents) must be atomic. Implement it with a session and withTransaction: decrement the source tree's bookmarkCount, increment the target's, update the bookmark — then sabotage the last step and watch both counts roll back. Note: this needs a replica set, so start mongod accordingly (a single-node replica set is fine).

## Starter

```javascript
const session = client.startSession();
// TODO: session.withTransaction(async () => { ...ops with { session }... })
// TODO: finally { await session.endSession(); }
```

## Hints

- Every operation inside the callback must receive { session } or it silently runs OUTSIDE the transaction.
- A standalone mongod rejects transactions — mongod --replSet plus rs.initiate() is the local ritual.
- withTransaction already retries the callback on transient errors; your callback must be safe to run twice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


