
# 043 — $addFields and $bucket: Enrich and Sort Into Bins

## Concept

$addFields adds computed fields without dropping existing ones; $bucket groups values into numeric ranges with counts.

## Task

First enrich bookmarks with a popularity label via $addFields and a $switch on clickCount ('quiet', 'popular', 'viral'). Then, in a second pipeline, $bucket bookmarks by clickCount into boundaries [0, 10, 100, 1000] with counts per bin.

## Starter

```javascript
// TODO: $addFields: { popularity: { $switch: { branches: [...], default: 'quiet' } } }
// TODO: $bucket: { groupBy: '$clickCount', boundaries: [0, 10, 100, 1000], default: 'beyond', output: { count: { $sum: 1 } } }
```

## Hints

- $addFields is $project's generous sibling: everything stays, new fields join.
- $switch branches are evaluated in order — put the highest threshold first.
- Values outside all boundaries need the default bucket or the pipeline errors.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


