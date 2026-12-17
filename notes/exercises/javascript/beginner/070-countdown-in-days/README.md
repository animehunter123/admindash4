
# 070 — Countdown in Days

## Concept

Subtracting two Dates gives milliseconds; dividing converts to days, and Math.ceil/floor decide rounding.

## Task

A rocket launch Date is fixed in the future. Compute how many whole days remain from now, and also break the remaining time into days, hours and minutes with a small calculation chain.

## Starter

```javascript
const launch = new Date(Date.now() + 1000 * 60 * 60 * 49 + 1000 * 60 * 90);
// TODO: whole days remaining
// TODO: days, hours, minutes breakdown
```

## Hints

- dateA - dateB is milliseconds; there are 1000*60*60*24 ms in a day.
- Use Math.floor for whole units, then subtract and repeat for the next unit down.
- Keep a remainder variable you whittle down instead of recomputing from scratch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


