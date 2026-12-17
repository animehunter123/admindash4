
# 048 — The Context + Reducer Store

## Concept

Combining useReducer with context builds a tiny app-wide store: one dispatch, many readers.

## Task

Build a BookmarksStore: a provider holding bookmarks in a reducer (add/remove/rename), exposing state and dispatch via two contexts (or one), consumed by a list and an add-form in different corners of the tree.

## Starter

```jsx
const StateCtx = createContext(null); const DispatchCtx = createContext(null);
function bookmarksReducer(state, action) { /* TODO: add/remove/rename */ }
// TODO: provider with useReducer; useBookmarks()/useDispatch() hooks
```

## Hints

- Splitting state and dispatch contexts prevents dispatch-only consumers re-rendering on state change.
- Custom hooks hide the two useContext calls from components.
- This is the pattern Redux formalizes — you are building its skeleton.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


