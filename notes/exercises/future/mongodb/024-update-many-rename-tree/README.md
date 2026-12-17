
# 024 — updateMany: The Great Tree Rename

## Concept

updateMany(filter, update) applies the same update to every matching document and reports the totals.

## Task

The 'System' tree is being rebranded 'Bookmarks' (sound familiar?). Use updateMany to rename the tree field on every affected bookmark in one call, and report how many documents matched versus modified.

## Starter

```javascript
// TODO: updateMany({ tree: 'System' }, { $set: { tree: 'Bookmarks' } })
```

## Hints

- Filter first, update second — rehearsing the filter with countDocuments prevents rebranding the wrong forest.
- The update shape is identical to updateOne's; only the reach differs.
- There is no undo button; a backup or a dry-run count is the professional's parachute.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


