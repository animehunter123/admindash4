
# 064 — Rest the Leftovers

## Concept

Rest parameters collect remaining arguments into a real array inside a function.

## Task

Write a shout(first, ...rest) function for a roll-call app: it greets the first name normally and returns the rest as an array it can count and join. Call it with four names and print both parts.

## Starter

```javascript
function shout(first, ...rest) {
  // TODO: return an object or message using first and rest
}
// TODO: call shout with four names and log the result
```

## Hints

- ...rest must be the last parameter and becomes a genuine array.
- rest has full array methods — length, join, map all work.
- With only one argument, rest is simply an empty array, not undefined.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


