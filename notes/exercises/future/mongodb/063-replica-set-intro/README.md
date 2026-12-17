
# 063 — One Node Is a Replica Set Too

## Concept

A replica set is a group of mongod nodes sharing an oplog; one primary takes writes, secondaries replicate and can serve reads.

## Task

Stand up a single-node replica set on your machine, initiate it, and watch your node become PRIMARY. Inspect rs.status() and peek at the oplog collection — this one setup unlocks change streams, transactions and everything else in this section.

## Starter

```javascript
// mongod --replSet rs0 --dbpath ... (single node is fine)
// TODO: rs.initiate() in mongosh, wait for PRIMARY
// TODO: rs.status() — find your member's stateStr
```

## Hints

- A single-node replica set (rs.initiate()) is enough for change streams and transactions — and is the dev standard.
- rs.status() shows members and their states; rs.conf() shows the configuration.
- The oplog (local.oplog.rs) is the capped collection every secondary tails.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


