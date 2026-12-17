
# 075 — Selecting Columns, Keeping Types

## Concept

A select(...cols) builder generic over row type and picked keys returns Pick<Row, K> projections end to end.

## Task

Write from<Row>(rows: Row[]) returning a builder with .select<K extends keyof Row>(...cols: K[]) producing Pick<Row, K>[] and .where(pred) filtering before projection, then run a Node query selecting only title and url.

## Starter

```typescript
function from<Row>(rows: readonly Row[]) {
  // TODO: builder object with where + select<K extends keyof Row>
}
```

## Hints

- select's runtime maps rows to fresh objects copying only the listed keys.
- where should return the same builder type so chaining order is free.
- The final array's element type must literally be Pick<Node, 'title' | 'url'> — hover to verify.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


