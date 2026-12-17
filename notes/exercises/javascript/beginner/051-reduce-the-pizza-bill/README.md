
# 051 — Reduce the Pizza Bill

## Concept

Array.prototype.reduce() folds an array into one value using an accumulator and a starting value.

## Task

A pizza night got out of hand. Given an array of slice prices, use reduce() to total the bill, then use reduce() again to count how many slices cost more than 3.

## Starter

```javascript
const slices = [2.5, 4, 3.5, 5, 2, 4.5];
// TODO: total the prices with reduce
// TODO: count the slices over 3 with reduce
```

## Hints

- reduce takes a callback and a second argument: the accumulator's starting value.
- In the callback, the first parameter is the running total and the second is the current item.
- For counting, your accumulator is just a number you add 1 to when the test passes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


