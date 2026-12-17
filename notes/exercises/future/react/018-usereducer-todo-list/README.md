
# 018 — Reducer-Powered Todo Tower

## Concept

List state (add/toggle/remove) fits a reducer where each action transforms the array immutably.

## Task

Rebuild a todo list on useReducer with add, toggle and remove actions, ids minted outside the reducer (pass them in the action), and a filter derived during render — not stored in state.

## Starter

```jsx
function todosReducer(todos, action) {
  // TODO: 'add' (action.id, action.text), 'toggle', 'remove'
  return todos;
}
let nextId = 1;
// TODO: component dispatching with nextId++
```

## Hints

- Mint ids in the event handler and include them in the action — reducers stay pure and testable.
- toggle maps the array, spreading only the changed todo.
- Filtering for display is derived data: compute it in render from todos + filter state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


