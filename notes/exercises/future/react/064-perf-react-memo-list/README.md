
# 064 — React.memo the Row, Save the List

## Concept

React.memo skips re-rendering a component when its props are shallowly unchanged — powerful for long lists, useless with unstable props.

## Task

A 500-row bookmark list re-renders every row when one row is starred: memoize the row component AND stabilize the callbacks/objects passed to it, proving via render logs that only the starred row re-renders.

## Starter

```jsx
const BookmarkRow = memo(function BookmarkRow({ bookmark, onStar }) {
  console.log('render row', bookmark.id);
  return <li>{bookmark.title}</li>;
});
// TODO: parent with useCallback onStar(id) — pass id, not a per-row closure
```

## Hints

- onStar={() => star(b.id)} creates a new function per row per render — pass the id up instead.
- Passing a fresh object prop ({...b}) also defeats memo; pass primitives or stable objects.
- Measure first: the console log is your profiler here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


