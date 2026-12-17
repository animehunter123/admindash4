
# 042 — $lookup: The Join Arrives

## Concept

$lookup performs a left outer join: it embeds matching documents from another collection into an array field.

## Task

Trees live in their own collection now (foreshadowing!). Aggregate bookmarks with a $lookup that attaches each bookmark's tree document as treeInfo, then $unwind it (carefully) and print 'title — tree displayName'.

## Starter

```javascript
// TODO: aggregate([{ $lookup: { from: 'trees', localField: 'treeId', foreignField: '_id', as: 'treeInfo' } }, ...])
```

## Hints

- localField is on YOUR documents; foreignField is on the from-collection's documents.
- $lookup always produces an array, even for exactly one match — hence the careful $unwind.
- An empty array after $lookup means no match; preserveNullAndEmptyArrays on $unwind keeps orphans visible.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


