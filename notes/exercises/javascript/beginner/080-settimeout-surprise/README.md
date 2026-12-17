
# 080 — setTimeout Surprise

## Concept

setTimeout(fn, ms) schedules one delayed call and returns an id that clearTimeout() can cancel.

## Task

A 'surprise' message is scheduled to appear after 3 seconds, but a Cancel button gives the user cold feet. Wire both: schedule the message, and make Cancel clear the timer so nothing appears.

## Starter

```javascript
const msg = document.querySelector('#msg');
const cancelBtn = document.querySelector('#cancel');
// TODO: schedule msg.textContent change after 3000ms, keep the id
// TODO: cancel button clears that timer
```

## Hints

- Store the return value of setTimeout — it is the only handle for canceling.
- Delays are in milliseconds, and they are a minimum wait, not a promise.
- Code after setTimeout runs immediately; only the callback waits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


