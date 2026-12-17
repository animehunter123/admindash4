
# 053 — Find the Missing Cat

## Concept

Array.prototype.find() returns the first matching item and findIndex() returns its position, or -1.

## Task

The shelter's cat list is an array of objects with name and adopted flags. Find the first cat not yet adopted, and find the index of the cat named 'Miso' so staff can update her record.

## Starter

```javascript
const cats = [
  { name: 'Miso', adopted: true },
  { name: 'Bean', adopted: false },
  { name: 'Pip', adopted: false }
];
// TODO: find the first unadopted cat
// TODO: find Miso's index
```

## Hints

- find and findIndex both take a test function, like filter does.
- find returns undefined when nothing matches — check for that before using the result.
- The test receives each cat object, so test a property on it, not the object itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


