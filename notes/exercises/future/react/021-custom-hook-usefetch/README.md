
# 021 — useFetch: One Hook to Load Them

## Concept

A custom hook encapsulating fetch returns { data, loading, error } and handles the ignore-flag race cleanup.

## Task

Extract a reusable useFetch(url) hook from scratch: it refetches when url changes, ignores responses arriving after a newer request or unmount, and exposes loading and error states — then use it for two different URLs in one page.

## Starter

```jsx
function useFetch(url) {
  const [data, setData] = useState(null);
  // TODO: loading/error state, effect with ignore flag
  return { data, loading: false, error: null };
}
```

## Hints

- The cleanup sets let ignore = true; the .then checks it before setData.
- Reset loading (and arguably data) whenever url changes.
- Return an object so callers destructure only what they need.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


