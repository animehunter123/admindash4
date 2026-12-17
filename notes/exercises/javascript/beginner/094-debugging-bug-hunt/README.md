
# 094 — Debugging: Bug Hunt

## Concept

Systematic debugging: reproduce, read the error, inspect values at the failure point, fix one thing at a time.

## Task

The provided cart total function returns NaN and sometimes throws. Using console logs or breakpoints at each step, find the two distinct bugs (a string price sneaking in, and a missing property) and fix them so the total is correct and robust.

## Starter

```javascript
function total(cart) {
  let sum = 0;
  for (const item of cart) { sum += item.price * item.qty; }
  return sum;
}
const cart = [{ price: 5, qty: 2 }, { price: '3', qty: 1 }, { price: 4 }];
console.log(total(cart)); // expect 17
```

## Hints

- Log typeof each price inside the loop — one of these things is not a number.
- NaN poisons every later addition; find where it first appears, not where it surfaces.
- A missing qty is undefined, and number * undefined is the second NaN source — default it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


