
# 017 — useReducer: The Vending Machine

## Concept

useReducer centralizes state transitions in a reducer (state, action) => newState, dispatched by action objects.

## Task

Model a vending machine with useReducer: state holds credit and stock; actions insert coin, buy (refusing when credit or stock is short), and refund — illegal buys must leave state untouched.

## Starter

```jsx
const initial = { credit: 0, stock: 3 };
function reducer(state, action) {
  // TODO: switch on action.type: 'coin', 'buy', 'refund'
  return state;
}
// TODO: component with useReducer and dispatch buttons
```

## Hints

- Return the SAME state object for illegal actions — no change, no re-render cost.
- Actions are plain objects: dispatch({ type: 'coin' }).
- Keep the reducer pure: no mutation, always build new state when changing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


