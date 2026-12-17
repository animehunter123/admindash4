
# 081 — An Interval Clock That Stops

## Concept

setInterval(fn, ms) repeats until clearInterval(id) stops it.

## Task

Build a seconds counter that ticks up in the page every second, and a Stop button that freezes it. Bonus discipline: make sure pressing a Start button twice does not create two racing intervals.

## Starter

```javascript
let seconds = 0;
let timerId = null;
const out = document.querySelector('#clock');
// TODO: start button begins one interval
// TODO: stop button clears it and resets timerId
```

## Hints

- Guard the start: only create an interval when timerId is null.
- clearInterval needs the exact id setInterval returned.
- Set timerId back to null after clearing so Start works again.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


