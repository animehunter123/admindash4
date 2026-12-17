
# 016 — useCallback and the Polite Child

## Concept

useCallback returns a stable function identity across renders until its deps change, which matters when passed to memoized children.

## Task

A parent re-renders on every keystroke of an unrelated input while rendering a React.memo child button: wrap the child's onClick in useCallback so the child stops re-rendering, and verify with a render counter in the child.

## Starter

```jsx
const ChildButton = memo(function ChildButton({ onPress }) {
  console.log('child render');
  return <button onClick={onPress}>press</button>;
});
// TODO: parent with useCallback'd handler
```

## Hints

- A fresh arrow function prop defeats memo every render.
- useCallback(fn, []) keeps identity while fn reads no changing values.
- If the handler needs current state, use the functional setState form to keep deps empty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


