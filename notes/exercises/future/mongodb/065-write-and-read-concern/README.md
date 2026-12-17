
# 065 — Majority Rules

## Concept

Write concern { w: 'majority', j: true } waits until most nodes have the write (journaled) before acknowledging it.

## Task

A bookmark the user just saved must survive the primary dying a second later. Insert with majority write concern and journaling, read back with majority read concern, and explain in comments exactly which failure each of the two settings protects against.

## Starter

```javascript
// TODO: insert a bookmark with writeConcern { w: 'majority', j: true }
// TODO: read it back with readConcern { level: 'majority' }
// TODO: comment: what failure does each setting survive?
```

## Hints

- w: 1 (the old default feel) acknowledges after the primary alone — fast, losable in a failover.
- readConcern: 'majority' is the read-side partner: only data majority-committed is visible.
- Set write concern on the client or per write operation, like read preference.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


