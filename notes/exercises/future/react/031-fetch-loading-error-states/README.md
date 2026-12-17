
# 031 — Loading, Error, Data: The Trio

## Concept

Async UI needs three explicit states; a fetch effect sets loading, then data or error, keyed by its inputs.

## Task

Fetch a list of bookmarks from a fake endpoint (a promise-returning stub is fine): render a spinner while loading, the error message with a Retry button on failure, and the list on success — Retry must actually refetch.

## Starter

```jsx
function BookmarkList() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  // TODO: effect fetching on [attempt]; retry increments attempt
  return <div />;
}
```

## Hints

- Making attempt a dep turns Retry into a one-liner.
- Always catch: an unhandled rejection leaves the spinner forever.
- Conditional rendering per status keeps each branch simple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


