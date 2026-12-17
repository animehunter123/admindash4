
# 055 — Flatten the Nested Drawers

## Concept

flat() unwraps nested arrays one level (or more), and flatMap() maps then flattens in one step.

## Task

Your junk drawers are arrays inside an array. Flatten them into one list of items, then use flatMap() on an array of sentences to get one flat array of every word.

## Starter

```javascript
const drawers = [['keys', 'tape'], ['pens'], ['coins', 'string']];
const sentences = ['hi there', 'good morning all'];
// TODO: flatten drawers into one array
// TODO: flatMap sentences into words
```

## Hints

- flat() with no argument flattens one level; pass a number for deeper nesting.
- flatMap's callback should return an array for each item — split() does that for a sentence.
- Both methods return new arrays; the originals stay nested.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


