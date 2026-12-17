
# 052 — Every Descendant, One Query

## Concept

$graphLookup recursively follows a pointer field (parentId) to collect a document's descendants in a tree.

## Task

Folders in Mongo are documents pointing at their parent. Starting from one folder document, use $graphLookup to fetch its entire subtree — children, grandchildren and beyond — in a single aggregation, with each descendant's depth recorded.

## Starter

```javascript
// folders: { _id, name, parentId }  (parentId null at roots)
// TODO: $match one folder, then $graphLookup for its descendants
```

## Hints

- startWith: '$_id', connectFromField: '_id', connectToField: 'parentId' walks downward.
- as: names the array of found documents; depthField records how deep each one sits.
- maxDepth bounds the walk — leave it off and the whole subtree comes back.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


