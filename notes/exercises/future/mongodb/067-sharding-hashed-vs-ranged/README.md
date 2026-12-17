
# 067 — Hashed Versus Ranged

## Concept

Ranged shard keys split data into chunks by value ranges; hashed shard keys hash the key first for even spread at the cost of range queries.

## Task

On a sharded cluster (a local sharded sandbox or Atlas), shard one collection by a hashed user key and another by a ranged timestamp, insert enough documents to form chunks, and read sh.status() to see how the data spread. Note which of your two collections can still answer range queries efficiently.

## Starter

```javascript
// on a sharded cluster (or sharded Atlas sandbox)
// TODO: sh.enableSharding('appdb')
// TODO: shard bookmarks by { userId: 'hashed' }, events by { ts: 1 }
// TODO: sh.status() and read the chunk distribution
```

## Hints

- sh.shardCollection('db.bookmarks', { userId: 'hashed' }) is the hashed form.
- Chunks migrate between shards via the balancer; sh.status() shows the layout.
- A hashed key cannot serve range queries on that key efficiently — that is the trade.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


