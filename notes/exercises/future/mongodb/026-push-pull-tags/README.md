
# 026 — $push and $pull: Tag Tug of War

## Concept

$push appends to an array field; $pull removes elements matching a value or condition.

## Task

Tag a bookmark 'database' with $push, then change your mind and $pull it back off. Then $push two tags at once using $each, because one trip is for amateurs.

## Starter

```javascript
// TODO: updateOne({ _id }, { $push: { tags: 'database' } })
// TODO: updateOne({ _id }, { $pull: { tags: 'database' } })
// TODO: $push with { $each: ['sql', 'mongo'] }
```

## Hints

- $pull with a plain value removes ALL occurrences equal to it, not just the first.
- $push onto a missing field creates the array; onto a non-array field, it errors.
- $pull also accepts a condition object, e.g. removing scores below a threshold.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


