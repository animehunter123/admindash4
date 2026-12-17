
# 045 — Top Clicked, Pipeline Style

## Concept

Combining $match, $sort and $limit in a pipeline reproduces (and extends) cursor sorting with stage-level control.

## Task

Write the 'trending in Bookmarks' widget as a pipeline: $match the tree and clickCount above zero, $sort by clicks descending, $limit 3, $project just title and clickCount. Then swap $match and $sort order in a copy and explain why the answer (but not the efficiency) stays the same — or catch the case where it does not.

## Starter

```javascript
// TODO: aggregate([...]) for trending
// TODO: reordered variant + your explanation in a comment
```

## Hints

- $limit before $sort would crown the first three documents it met, sorted or not — order of stages is semantics.
- Mongo's optimizer can merge a $sort+$limit into a top-k sort; the explain plan shows it.
- Pipelines and find agree here by design; pipelines pull ahead when reshaping enters.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


