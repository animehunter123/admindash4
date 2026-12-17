
# 071 — JSON, Pretty and Deep

## Concept

JSON.stringify(value, null, indent) pretty-prints, and JSON.parse restores nested structures as plain objects/arrays.

## Task

A game save object has nested inventory arrays. Pretty-print it with 2-space indent for a debug view, parse it back, and change the parsed copy's gold amount — then show the original string did not change.

## Starter

```javascript
const save = { player: 'Ada', gold: 120, bag: ['rope', 'torch'] };
// TODO: pretty-print save
// TODO: parse it back, change gold, log both
```

## Hints

- The second stringify argument can be null when you only want indentation.
- parse returns a fresh object — mutating it cannot reach the original string.
- JSON cannot hold functions or undefined; note what happens if you add one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


