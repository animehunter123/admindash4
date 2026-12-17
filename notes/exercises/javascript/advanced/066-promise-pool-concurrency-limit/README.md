
# 066 — Promise Pool: Concurrency Limit

## Concept

A concurrency pool runs at most N promise factories at once, starting the next as each settles.

## Task

Given ten task factories that each take ~200ms, run them with a limit of 3 concurrent, collect results in original order, and log the maximum concurrency actually observed (tracked with a counter) to prove the limit held.

## Starter

```javascript
async function pool(factories, limit) {
  // TODO: run at most `limit` at a time, preserve result order
}
const tasks = Array.from({ length: 10 }, (_, i) =>
  () => new Promise(r => setTimeout(() => r(i), 200)));
// TODO: pool(tasks, 3) and log results + observed max concurrency
```

## Hints

- Store results by index, not by push order, or completion order scrambles them.
- A worker pattern helps: spawn `limit` async workers pulling from a shared index.
- Increment a running counter when a task starts, decrement in finally, and record the peak.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


