
# 005 — ObjectId: A Tiny Time Machine

## Concept

An ObjectId is a 12-byte id whose first 4 bytes are a creation timestamp, so ids roughly sort by creation time.

## Task

Generate three ObjectIds a second apart (fake it with ObjectId.createFromTime if patience is scarce), extract each one's timestamp with getTimestamp(), and show that comparing the ids as strings matches comparing their times. Then convert one to its hex string and back.

## Starter

```javascript
const { ObjectId } = require('mongodb');
// TODO: create ids, print getTimestamp() for each
// TODO: new ObjectId(hexString) round trip
```

## Hints

- new ObjectId() needs no server — ids are minted client-side.
- ObjectId.createFromTime(seconds) builds an id from a bare timestamp, handy for range queries later.
- An invalid hex string throws; wrap one bad conversion in try/catch and read the error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


