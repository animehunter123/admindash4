
# 055 — Top Three per Folder, Joined

## Concept

$lookup with let and a sub-pipeline performs correlated joins with conditions beyond simple equality.

## Task

For the homepage you need every folder joined with only its three newest bookmarks — a plain equality $lookup cannot express the limit. Use the pipeline form of $lookup with let variables to attach exactly the top three per folder.

## Starter

```javascript
// folders and bookmarks(folderId, createdAt)
// TODO: $lookup with let + pipeline: match folder, sort newest, $limit 3
```

## Hints

- let declares variables from the outer document; the inner pipeline references them as $$name.
- The inner pipeline can $match with $expr, sort, and limit — e.g. each folder's 3 newest bookmarks.
- This is the aggregation answer to exercise 48's top-N-per-group window query in SQL.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


