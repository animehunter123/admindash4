
# 082 — A Tiny Cache in a Ref

## Concept

Caching fetched data by key in a ref/Map avoids refetching on revisit while staying inside one component tree.

## Task

Upgrade the bookmark detail panel with a simple cache: revisiting an already-viewed bookmark renders instantly from cache (with a 'cached' note in dev UI), while a Refresh button forces a real refetch.

## Starter

```jsx
function DetailPanel({ id, fetcher }) {
  const cacheRef = useRef(new Map());
  const [data, setData] = useState(null);
  // TODO: effect: cache hit -> setData immediately; miss -> fetch + store
  return <div>{data?.title}</div>;
}
```

## Hints

- A ref-held Map persists across renders without causing them.
- Cache the resolved data, keyed by id.
- Decide staleness policy (here: cache forever until Refresh) and state it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


