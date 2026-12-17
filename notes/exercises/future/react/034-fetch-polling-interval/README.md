
# 034 — Polling the Scoreboard

## Concept

Polling = fetch on an interval inside an effect, with cleanup and a pause when the tab or toggle says so.

## Task

A live scoreboard refetches scores every 3 seconds, pauses when a 'Live' toggle is off, and never stacks overlapping requests if one fetch runs long (skip a tick while one is in flight).

## Starter

```jsx
function Scoreboard() {
  const [live, setLive] = useState(true);
  const [scores, setScores] = useState([]);
  // TODO: effect on [live]: immediate fetch + interval, in-flight guard ref
  return <div>{scores.length}</div>;
}
```

## Hints

- The in-flight guard is a ref boolean set before fetch and cleared in finally.
- Fetch once immediately, then on the interval — users hate a 3s blank.
- Cleanup clears the interval; toggling live off must stop everything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


