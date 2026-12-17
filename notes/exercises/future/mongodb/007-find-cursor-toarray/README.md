
# 007 — Cursors: Documents on a Conveyor Belt

## Concept

collection.find(filter) returns a cursor; toArray() collects it, and for await...of streams it document by document.

## Task

Fetch all bookmarks in the Bookmarks tree twice: once with toArray() into a list you print with a count, and once streaming with for await...of printing each title as it arrives. Same documents, two postures.

## Starter

```javascript
// TODO: const docs = await bookmarks.find({ tree: 'Bookmarks' }).toArray();
// TODO: for await (const doc of bookmarks.find({ tree: 'Bookmarks' })) { ... }
```

## Hints

- find() itself runs no query — the conveyor starts when you consume the cursor.
- A cursor can only be consumed once; a second toArray on the same cursor is a disappointment.
- Streaming shines when the result is bigger than your memory budget.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


