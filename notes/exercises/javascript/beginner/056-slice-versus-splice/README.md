
# 056 — Slice versus Splice

## Concept

slice() copies a portion without mutating; splice() inserts/removes in place and returns what it removed.

## Task

A playlist array needs surgery: copy the middle three songs with slice() (playlist unchanged), then use splice() to remove the second song and insert 'New Jam' in its place, logging what was removed.

## Starter

```javascript
const playlist = ['Intro', 'Old Song', 'Mid A', 'Mid B', 'Mid C', 'Finale'];
// TODO: slice out the three Mid songs
// TODO: splice-replace 'Old Song' with 'New Jam'
```

## Hints

- slice(start, end) stops before end and never mutates.
- splice(start, deleteCount, ...items) — the items after deleteCount get inserted.
- Log the playlist before and after each step to prove which one mutated it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


