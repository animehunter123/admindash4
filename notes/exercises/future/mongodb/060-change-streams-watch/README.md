
# 060 — The Collection That Talks Back

## Concept

collection.watch() (change streams) emits events for inserts, updates and deletes on a collection.

## Task

Make the bookmark list feel alive: open a change stream on the bookmarks collection from a Node script, log each change event, then insert, update and delete bookmarks from mongosh and watch all three event types arrive.

## Starter

```javascript
const { MongoClient } = require('mongodb');
// TODO: connect, bookmarks.watch()
// TODO: log operationType + title on each change
// TODO: insert a bookmark from another shell and watch it arrive
```

## Hints

- Change streams require a replica set — even a single-node one (exercise 63 sets that up).
- Each event carries operationType and fullDocument (for inserts by default).
- In the Node driver the stream is an EventEmitter: stream.on('change', ...).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


