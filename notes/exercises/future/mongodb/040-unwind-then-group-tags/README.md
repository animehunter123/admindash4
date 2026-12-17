
# 040 — $unwind: Exploding the Tag Array

## Concept

$unwind emits one document per array element, letting $group then count per element.

## Task

Rank the tags: $unwind the tags array so each bookmark contributes one document per tag, $group by tag with a count, $sort descending and $limit to the top 5. Print the leaderboard.

## Starter

```javascript
// TODO: aggregate([{ $unwind: '$tags' }, { $group: ... }, { $sort: ... }, { $limit: 5 }])
```

## Hints

- After $unwind, the tags field is a single string per document — grouping on it is then ordinary.
- Documents with empty or missing tags vanish at $unwind unless preserveNullAndEmptyArrays is set.
- $limit as a stage ends the pipeline early; place it after the sort or the top 5 is fiction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


