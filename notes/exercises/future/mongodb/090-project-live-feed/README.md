
# 090 — Mini-Project: The Live Feed

## Concept

Mini-project: live bookmark feed — a change stream pushing new/changed bookmarks to a simple in-memory view with resume support.

## Task

Assemble the live feed: a Node script that maintains an always-current in-memory map of bookmarks from a change stream — inserts add, updates refresh via updateLookup, deletes remove — survives a restart using its saved resume token, and prints the live bookmark count after every event.

## Starter

```javascript
// TODO: maintain Map<id, doc> from a change stream on bookmarks
// TODO: persist resume token per event; reopen-on-error logic
// TODO: print the live count after each event
```

## Hints

- Glue exercises 60–62 together: filtered watch, updateLookup, persisted resume tokens.
- Keep the in-memory view keyed by document _id; deletes remove keys.
- Handle the stream 'error' event by reopening with the last saved token.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


