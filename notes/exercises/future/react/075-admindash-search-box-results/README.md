
# 075 — Search Box with Live Results

## Concept

A search UI combines controlled input, debounced query, scored/filtered results and keyboard selection state.

## Task

Build admindash's search in React: an input filtering bookmark data by title/tags/url with simple scoring (title hits beat tag hits beat url hits), results sorted by score, ArrowUp/Down moving an active result, Enter 'opening' it (console.log is fine).

## Starter

```jsx
function SearchBox({ bookmarks }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  // TODO: debounced query, scored results, key handling, result list with active class
  return <div><input value={query} onChange={e => setQuery(e.target.value)} /></div>;
}
```

## Hints

- Score: +3 title includes, +2 tag includes, +1 url includes (case-insensitive); filter score > 0, sort desc.
- Reset active to 0 whenever the result set changes.
- Reuse your useDebouncedValue hook — that was the warm-up for this.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


