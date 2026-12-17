
# 096 — Dump, Restore, Verify

## Concept

Backup concepts: mongodump archives a database (BSON + metadata); mongorestore replays it, indexes and validators included or not, your flags decide.

## Task

Perform the backup drill for your Mongo bookmark database: dump it with mongodump, restore it into a scratch database with --drop, and verify collection counts and one text search match the original. Write the commands down as a runbook in comments.

## Starter

```javascript
// shell drill:
// TODO: mongodump your bookmark database to a dated folder
// TODO: mongorestore --drop into a scratch database; compare counts
```

## Hints

- mongodump --db appdb --out backup/ writes per-collection .bson files; --archive compresses to one file.
- mongorestore --drop is the clean-slate restore; without it, restores merge into existing data.
- A backup is only proven by restoring it somewhere scratch and counting documents.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


