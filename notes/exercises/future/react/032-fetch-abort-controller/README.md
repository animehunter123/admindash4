
# 032 — AbortController to the Rescue

## Concept

Passing an AbortController's signal to fetch and aborting in cleanup cancels stale requests cleanly.

## Task

A detail panel fetches whichever bookmark id is selected: use AbortController in the effect cleanup so rapid clicking through ids never lets an older, slower response overwrite the newest selection.

## Starter

```jsx
function BookmarkDetail({ id }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    const ctrl = new AbortController();
    // TODO: fetch(url, { signal: ctrl.signal }); cleanup aborts; ignore AbortError
  }, [id]);
  return <div>{data?.title}</div>;
}
```

## Hints

- fetch rejects with an AbortError on abort — swallow exactly that error.
- Cleanup runs before the next effect, so the newest request always wins.
- This replaces the boolean ignore flag when real fetch is available.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


