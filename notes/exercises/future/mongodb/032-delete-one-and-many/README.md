
# 032 — deleteOne, deleteMany, and Regret Management

## Concept

deleteOne removes the first match; deleteMany removes all matches; both report deletedCount.

## Task

Delete one specific bookmark by id with deleteOne, then purge every bookmark in a 'Trash' tree with deleteMany. Print both deletedCounts, and first rehearse the purge with countDocuments so the number surprises nobody.

## Starter

```javascript
// TODO: deleteOne({ _id })
// TODO: countDocuments({ tree: 'Trash' }) rehearsal, then deleteMany({ tree: 'Trash' })
```

## Hints

- deleteMany({}) empties a collection with no confirmation dialog — the empty filter is the most dangerous object in MongoDB.
- deletedCount is the receipt; check it like one.
- drop() removes the whole collection including indexes — different tool, bigger hammer.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


