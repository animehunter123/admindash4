
# 080 — Board with Paging, React Style

## Concept

Client paging slices derived data by page state; changing the filter resets to page one — a derived-state discipline test.

## Task

Give the message-board list paging: 20 posts per page (page-size selectable 5/10/20/50), a text filter, page buttons with total count, and the invariant that filtering or changing page size returns to page 1.

## Starter

```jsx
function BoardList({ posts }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [q, setQ] = useState('');
  // TODO: filtered = ...; pageCount; visible slice; controls resetting page
  return <div />;
}
```

## Hints

- visible = filtered.slice((page-1)*pageSize, page*pageSize).
- Reset page inside the same handlers that set q/pageSize — not in an effect.
- Clamp page if deletions shrink pageCount below it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


