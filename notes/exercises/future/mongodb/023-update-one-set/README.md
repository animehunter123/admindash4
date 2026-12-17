
# 023 — $set: The Surgical Update

## Concept

updateOne(filter, { $set: {...} }) changes only the named fields of the first matching document.

## Task

Rename one bookmark's title and stamp its updatedAt with $set, leaving every other field untouched. Print the result's matchedCount and modifiedCount, then fetch the document to admire how little else moved.

## Starter

```javascript
// TODO: updateOne({ _id }, { $set: { title: 'New Title', updatedAt: new Date() } })
```

## Hints

- An update document MUST use operators — handing updateOne a plain document is replacement, and the driver will complain in modern versions.
- matchedCount counts filter hits; modifiedCount counts documents actually changed (setting the same value modifies nothing).
- updateOne touches at most one document even if the filter matches thousands.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


