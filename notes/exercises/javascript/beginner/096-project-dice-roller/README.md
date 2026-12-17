
# 096 — Project: Dice Roller

## Concept

A small project combining random numbers, DOM updates and a history array.

## Task

Build a dice roller: a Roll button rolls two dice, shows both faces and their total, announces 'Doubles!' when they match, and keeps a rolling history list of the last five results on the page.

## Starter

```javascript
const history = [];
function rollDie() { /* TODO: return 1-6 */ }
// TODO: roll button handler: roll two, render, update history (max 5)
```

## Hints

- Math.floor(Math.random() * 6) + 1 gives a fair die face.
- unshift adds the newest result to the front; trim the array to length 5.
- Rebuild the history list's DOM from the array each roll — state first, view second.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


