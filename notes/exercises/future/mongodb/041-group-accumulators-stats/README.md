
# 041 — $avg, $max, $min: Tree Vital Signs

## Concept

$group accumulators compute statistics per bucket in a single pass.

## Task

For each tree, report the average clickCount, the most-clicked bookmark's count, and the total clicks — one $group stage with three accumulators. Format the average to one decimal in a final $project (or in JS, and confess which you chose).

## Starter

```javascript
// TODO: $group: { _id: '$tree', avgClicks: { $avg: '$clickCount' }, maxClicks: { $max: ... }, total: { $sum: ... } }
```

## Hints

- $avg ignores non-numeric values; missing clickCounts quietly abstain.
- Averaging needs the documents grouped first — the accumulator only sees its bucket.
- $round inside $project keeps the formatting in the pipeline if you prefer it there.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


