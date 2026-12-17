
# 081 — Both Writes or Neither

## Concept

Multi-document transactions in the Node driver run inside session.withTransaction, requiring a replica set.

## Task

Moving a bookmark between folders must also write an audit entry — both or neither. Implement the pair inside withTransaction on your replica set, then deliberately throw between the two writes and prove the bookmark never moved.

## Starter

```javascript
const session = client.startSession();
// TODO: session.withTransaction(async () => { move a bookmark + log it, both with { session } })
// TODO: force a failure mid-way; verify neither write landed
```

## Hints

- Start a session from the client; every operation in the transaction must receive { session }.
- withTransaction retries the callback on transient errors — the callback must be safe to re-run.
- Forgetting the session on one operation silently runs it outside the transaction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


