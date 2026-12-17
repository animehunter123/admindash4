
# 086 — Server State Is Not Client State

## Concept

Server data (cached, refetched, shared) and client UI state (open panels, drafts) have different lifecycles and should live in different places.

## Task

Sort a tangled component's state into two piles: move fetched bookmarks behind your useFetch/cache layer, keep only true UI state (selected id, panel open, draft text) in useState — and write comments justifying each placement.

## Starter

```jsx
function MixedPanel() {
  // BEFORE: bookmarks, loading, selectedId, draft, error, panelOpen all in useState
  // TODO: server data via hook; UI state local; comments per variable
  return <div />;
}
```

## Hints

- If two components need it and it came from a server, it is server state.
- Draft text is client state even though it will BECOME server data on save.
- This separation is what libraries like React Query formalize.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


