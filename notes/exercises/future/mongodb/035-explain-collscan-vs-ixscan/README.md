
# 035 — explain: Confessions of the Query Planner

## Concept

explain('executionStats') reveals whether a query used an index (IXSCAN) or read every document (COLLSCAN), and how many documents it examined.

## Task

Take the title-equality query on an unindexed field and explain it: record totalDocsExamined. Create an index on that field, explain again, and print the before/after stage names and documents examined like a proud performance review.

## Starter

```javascript
// TODO: find({ title: 'Rust Book' }).explain('executionStats') before index
// TODO: createIndex({ title: 1 }), explain after, compare
```

## Hints

- Dig into queryPlanner.winningPlan.stage and executionStats.totalDocsExamined in the explain output.
- In the driver, explain is a cursor method: .explain('executionStats').
- docsExamined close to nReturned is health; docsExamined close to the collection size is a cry for an index.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


