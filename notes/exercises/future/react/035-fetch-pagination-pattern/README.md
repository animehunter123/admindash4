
# 035 — Load More, Properly

## Concept

Paginated fetching appends pages to accumulated state, tracking page and hasMore from the response.

## Task

Build a bookmark browser over a paged fake API (page size 5): initial load, a 'Load more' button appending the next page without duplicates, and the button disappearing when the API reports no more pages.

## Starter

```jsx
function PagedBookmarks({ fetchPage }) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  // TODO: load(page) appending; hasMore from response.total
  return <div>{items.length}</div>;
}
```

## Hints

- Append with setItems(prev => [...prev, ...newPage]).
- hasMore = items.length + newPage.length < total from the response.
- Guard Load more while a page is loading to prevent duplicate appends.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


