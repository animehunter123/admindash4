
# 052 — Sort the Leaderboard

## Concept

Array.prototype.sort() sorts in place and needs a comparator function to sort numbers correctly.

## Task

A game leaderboard is upside down and the scores sort as text ('100' before '9'). Sort the scores numerically high to low, and sort an array of player names alphabetically without mutating the original names array.

## Starter

```javascript
const scores = [42, 100, 9, 77, 15];
const names = ['Zoe', 'amy', 'Karl', 'bob'];
// TODO: sort scores descending
// TODO: sort a copy of names A-Z, case-insensitively
```

## Hints

- A comparator returning a - b sorts ascending; flip it for descending.
- sort() mutates, so spread the array into a copy first when the original must survive.
- localeCompare() handles alphabetical order and case better than < and >.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


