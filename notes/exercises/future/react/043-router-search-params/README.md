
# 043 — Search Params as State

## Concept

useSearchParams reads/writes the query string as state, making searches shareable and bookmarkable via URL.

## Task

Put the bookmark search box's query in the URL (?q=rust): typing updates the params (debounced or on submit), reloading keeps the search, and clearing the box removes the param entirely.

## Starter

```jsx
import { useSearchParams } from 'react-router-dom';
function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  // TODO: input bound to q; setParams on change/submit
  return <div>{q}</div>;
}
```

## Hints

- setParams({ q: value }) replaces the query string.
- Omit the key (setParams({})) to clear it rather than leaving ?q=.
- The input's value derives from the URL — the URL is the state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


