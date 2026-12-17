
# 010 — Greater, Lesser, In, Out

## Concept

Comparison operators $gt, $gte, $lt, $lte, $in and $nin build range and set-membership filters.

## Task

Your bookmarks track a clickCount. Find the bookmarks clicked more than 10 times but fewer than 100, and separately those whose tree is in a list of two names — two queries, all operators, no loops over fetched documents.

## Starter

```javascript
// TODO: find({ clickCount: { ...range operators... } })
// TODO: find({ tree: { $in: ['Bookmarks', 'Administrative'] } })
```

## Hints

- Multiple operators on one field live together in one object: { $gt: 10, $lt: 100 }.
- $in takes an array of candidate values; $nin is its grumpy inverse.
- A plain { clickCount: 42 } is equality — operators only appear when the value is an object starting with $.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


