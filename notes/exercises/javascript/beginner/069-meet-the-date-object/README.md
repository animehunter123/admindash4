
# 069 — Meet the Date Object

## Concept

new Date() creates a date; getters like getFullYear, getMonth (0-based!) and getDate read its parts.

## Task

Create a Date for your next birthday and one for right now. Print the birthday as YYYY-MM-DD built from its getters, and print today's weekday name from an array of names indexed by getDay().

## Starter

```javascript
const now = new Date();
const birthday = new Date(2027, 0, 15); // careful: months!
// TODO: format birthday as YYYY-MM-DD
// TODO: print today's weekday name
```

## Hints

- getMonth() is 0-based, so add 1 when displaying — the constructor is 0-based too.
- padStart(2, '0') fixes single-digit months and days in your format.
- getDay() returns 0 for Sunday; index a names array with it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


