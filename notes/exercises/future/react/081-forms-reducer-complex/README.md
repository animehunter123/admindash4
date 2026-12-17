
# 081 — The Whole Form in a Reducer

## Concept

Complex forms centralize values, touched and submit status in one reducer, making every transition explicit and testable.

## Task

Rebuild the node editor form on useReducer: actions for field change, blur (touch), submit start/success/failure and reset — with validation derived from values during render, never stored.

## Starter

```jsx
const init = { values: { title: '', url: '' }, touched: {}, status: 'editing' };
function formReducer(state, action) { /* TODO: change/blur/submit/reset */ }
// TODO: editor component dispatching actions
```

## Hints

- One action per user intention keeps the reducer readable.
- Errors derive from state.values in render — the reducer stores facts, not conclusions.
- Reset returns the init object (or a fresh copy of it).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


