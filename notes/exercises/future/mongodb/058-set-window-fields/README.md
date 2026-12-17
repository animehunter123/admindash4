
# 058 — Window Functions, Mongo Style

## Concept

$setWindowFields computes ranking and running values over partitions without collapsing documents (Mongo's window functions).

## Task

Recreate the SQL window-function tricks in Mongo: rank bookmarks within each folder by visits and add a per-folder running total, keeping every document intact. Use $setWindowFields with the right partition, sort and output definitions.

## Starter

```javascript
// bookmarks: { title, folder, visitCount }
// TODO: $setWindowFields: rank within folder by visitCount
// TODO: add a running total of visits per folder
```

## Hints

- partitionBy plays the role of SQL's PARTITION BY; sortBy is the window order.
- $rank and $denseRank exist here too — compare with your SQL results from the sqlite track.
- A running total is $sum with a documents frame: [unbounded, current].

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


