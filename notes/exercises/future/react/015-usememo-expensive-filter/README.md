
# 015 — useMemo: Filter Once, Not Always

## Concept

useMemo caches a computed value and recomputes only when its dependencies change.

## Task

A component filters 5,000 generated bookmarks by a search string while an unrelated theme toggle re-renders it constantly: memoize the filter so toggling the theme does not re-filter (add a console counter inside the filter to prove it).

## Starter

```jsx
function BookmarkFilter({ items, query }) {
  const [dark, setDark] = useState(false);
  // TODO: const visible = useMemo(() => expensive filter, [items, query])
  return <div>{visible?.length}</div>;
}
```

## Hints

- The memo deps are exactly the inputs the computation reads: items and query.
- dark must NOT be a dep — that is the point of the exercise.
- useMemo is a performance hint, not a correctness tool; the result must be identical either way.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


