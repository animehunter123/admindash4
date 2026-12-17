
# 061 — Unpack the Suitcase (Arrays)

## Concept

Array destructuring assigns elements to variables by position, with skipping and defaults.

## Task

A packed trip array is ['passport', 'socks', 'charger', 'book']. Unpack the first item into its own variable, skip the socks, give the last slot a default of 'snacks' for a shorter test array, and print all three results.

## Starter

```javascript
const trip = ['passport', 'socks', 'charger', 'book'];
const shortTrip = ['passport'];
// TODO: destructure trip: first item, skip one, third item
// TODO: destructure shortTrip with a default for the missing item
```

## Hints

- An empty slot between commas skips that position.
- Defaults use = inside the pattern and only apply when the value is undefined.
- The pattern goes on the left of = and mirrors the array's shape.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


