
# 086 — Promise Intro: Coin Flip

## Concept

A Promise is created with resolve/reject callbacks and consumed with .then() and .catch().

## Task

Write flipCoin() returning a promise that resolves 'heads' or rejects with an Error('tails — you lose') after a short setTimeout, based on Math.random. Call it and log the win in .then and the loss in .catch.

## Starter

```javascript
function flipCoin() {
  return new Promise((resolve, reject) => {
    // TODO: setTimeout, then resolve or reject by chance
  });
}
// TODO: call flipCoin with .then and .catch
```

## Hints

- Only the first settle counts — resolve and reject are rivals, not partners.
- The executor function runs immediately; the delay belongs inside it.
- .catch receives whatever you passed to reject — an Error carries a message.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


