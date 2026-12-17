
# 055 — A Custom Iterable Range

## Concept

Implementing [Symbol.iterator]() makes any object work with for...of and spread.

## Task

Write a Range class (start, end, step) whose instances are iterable: for...of yields the sequence, spread collects it, and destructuring can take the first two values. Make the iterator return a fresh iterator on each pass so a Range can be looped twice.

## Starter

```javascript
class Range {
  constructor(start, end, step = 1) { Object.assign(this, { start, end, step }); }
  // TODO: [Symbol.iterator]() returning an iterator object
}
// TODO: for...of, spread, and double-loop the same Range
```

## Hints

- The iterator object needs a next() returning { value, done }.
- Keep the cursor in the iterator's own closure, not on the Range, or the second loop breaks.
- Symbol.iterator as a computed method name is what for...of actually looks up.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


