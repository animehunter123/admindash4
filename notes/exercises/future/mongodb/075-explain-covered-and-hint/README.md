
# 075 — Covered Queries and Forced Plans

## Concept

Covered queries, index intersection aside, the planner picks a winning plan and caches it; hint() can force an index for comparison.

## Task

Push explain further: design an index that makes a title-by-folder query fully covered (no FETCH stage in the plan), then use hint() to force a worse index and compare executionStats — planner's favorite versus your deliberate sabotage, in numbers.

## Starter

```javascript
// TODO: build an index that covers find({ folder }, { title: 1, _id: 0 })
// TODO: explain both the covered query and a hinted alternative
```

## Hints

- If the index contains every field the query returns (plus _id handling), the plan shows no FETCH — it is covered.
- hint({ folder: 1 }) forces a plan so you can benchmark planner's choice versus yours.
- Plan cache resets on restart and index builds; a 'suddenly slow' query is often a replanned one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


