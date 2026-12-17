
# 066 — Pick a Shard Key, Defend It

## Concept

Sharding partitions a collection across shards by a shard key; the choice of key decides distribution and query routing.

## Task

Paper sharding, the safe kind: for three collections (bookmarks owned by users, an append-only event log, a tag dictionary) choose a shard key for each and defend the choice — cardinality, hotspotting and which queries stay targeted versus scatter-gather. Write the defenses as comments; no cluster required.

## Starter

```javascript
// scenario cards (in comments): bookmarks by user, events by timestamp, tags by name
// TODO: pick a shard key for each scenario and defend it in 2 lines
// TODO: note which common query becomes a scatter-gather under your pick
```

## Hints

- A good shard key has high cardinality, even distribution and appears in your common queries.
- Monotonically increasing keys (like raw ObjectIds timestamps) hotspot the newest shard.
- mongos routes queries containing the shard key to specific shards; without it, every query scatter-gathers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


