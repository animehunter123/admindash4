
# 006 — findOne: First Come, Only Served

## Concept

collection.findOne(filter) returns the first matching document, or null when nothing matches.

## Task

Seed a few bookmarks, then use findOne to fetch the one titled 'Rust Book'. Also query for a title that does not exist and print the result — meeting null politely now saves a crash later.

## Starter

```javascript
// TODO: seed 3 bookmarks
// TODO: findOne({ title: 'Rust Book' })
// TODO: findOne({ title: 'The Book of Regrets' }) and print it
```

## Hints

- 'First' means natural storage order unless you sort — findOne promises no particular winner among equals.
- null, not undefined and not an exception, is the no-match answer.
- Equality on a field is the simplest filter: { field: value }.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


