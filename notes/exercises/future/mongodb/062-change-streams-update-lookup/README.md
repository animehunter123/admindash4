
# 062 — Updates with the Full Picture

## Concept

The fullDocument: 'updateLookup' option makes update events carry the document's post-update state.

## Task

An updates-only feed needs to show the bookmark as it now is, not just which fields twitched. Open a change stream with updateLookup enabled, edit a bookmark from another shell, and compare the event with the default update event shape.

## Starter

```javascript
// TODO: watch with { fullDocument: 'updateLookup' }
// TODO: update a bookmark's title from mongosh; inspect the event shape
```

## Hints

- By default update events only carry updateDescription (the changed fields).
- 'updateLookup' fetches the current document — it can still miss the exact moment's state under races; know the caveat.
- Delete events never have a full document; the documentKey is all you get.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


