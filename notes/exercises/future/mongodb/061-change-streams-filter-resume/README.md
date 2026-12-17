
# 061 — Resume Where You Left Off

## Concept

Change stream options filter events (pipeline as first watch argument) and resumeToken lets a stream resume after a disconnect.

## Task

Your live feed should only care about new bookmarks, and must not miss any while it restarts. Open a filtered change stream (inserts only), persist each event's resume token, kill the script, add bookmarks, and restart resuming from the saved token to catch up on what you missed.

## Starter

```javascript
// TODO: watch only inserts into bookmarks, log + persist each resume token
// TODO: kill the script, insert more bookmarks, restart with resumeAfter
```

## Hints

- Pass an aggregation pipeline like [{ $match: { operationType: 'insert' } }] to watch().
- Save event._id (the resume token) after each event; pass it back as resumeAfter when reopening.
- A resumed stream replays missed events from the oplog — if the token is too old, it errors and you must resync.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


