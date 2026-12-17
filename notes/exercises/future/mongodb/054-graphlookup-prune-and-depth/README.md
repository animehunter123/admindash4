
# 054 — Prune the Walk

## Concept

$graphLookup options maxDepth and restrictSearchWithMatch prune the recursive walk as it goes.

## Task

Two tree queries with guardrails: first fetch only a folder's direct children using $graphLookup with maxDepth, then fetch a full subtree that refuses to descend into archived folders using restrictSearchWithMatch. Compare the result sets on a tree with an archived branch.

## Starter

```javascript
// folders gain: { archived: Boolean }
// TODO: descendants of a folder, maxDepth 1
// TODO: descendants skipping archived subtrees via restrictSearchWithMatch
```

## Hints

- restrictSearchWithMatch applies a filter at every level of the walk, not just the end.
- Pruned branches stop expanding — a folder failing the match cuts off its children too.
- Combine with depthField to label results 'child', 'grandchild', … if you like.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


