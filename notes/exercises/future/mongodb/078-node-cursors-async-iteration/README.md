
# 078 — Cursors, Not Arrays

## Concept

Node driver cursors stream results batch by batch; async iteration (for await) is the idiomatic consumption pattern.

## Task

A 100,000-bookmark export must not be loaded into memory to count it. Iterate the find cursor with for await and a tuned batchSize, counting as you go, and write down why toArray() would have been the wrong tool even though it also 'works'.

## Starter

```javascript
const cursor = db.collection('bookmarks').find({}).batchSize(100);
// TODO: for await over the cursor, counting without toArray()
// TODO: compare memory behaviour in comments vs toArray()
```

## Hints

- find() returns a cursor immediately — no documents move until you iterate.
- cursor.batchSize(n) tunes the round trips; toArray() loads everything and is a memory trap on big results.
- for await (const doc of cursor) handles backpressure and closes the cursor for you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


