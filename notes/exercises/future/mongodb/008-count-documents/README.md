
# 008 — Counting Without Collecting

## Concept

countDocuments(filter) counts matches exactly; estimatedDocumentCount() uses metadata and is fast but approximate.

## Task

Count the bookmarks in each tree with countDocuments, then call estimatedDocumentCount() on the whole collection and write a comment explaining when the estimate is acceptable and when only the exact count will do.

## Starter

```javascript
// TODO: countDocuments({ tree: 'Bookmarks' }), countDocuments({ tree: 'Administrative' })
// TODO: estimatedDocumentCount() and the comment
```

## Hints

- countDocuments runs an aggregation under the hood — it reads real data.
- estimatedDocumentCount ignores filters entirely; that is the price of metadata speed.
- The old count() method is deprecated; these two are its heirs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


