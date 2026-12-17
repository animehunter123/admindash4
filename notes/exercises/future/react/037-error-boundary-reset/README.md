
# 037 — Resetting the Boundary

## Concept

A boundary recovers by clearing its error state, typically keyed by a resetKeys prop or an explicit retry that remounts children.

## Task

Extend the boundary with a 'Try again' button and a resetKeys prop: when the parent changes the selected bookmark id (a reset key), a crashed detail panel automatically retries instead of staying crashed.

## Starter

```jsx
class ErrorBoundary extends Component {
  // TODO: componentDidUpdate comparing prev resetKeys; reset() clearing state
}
// Parent: <ErrorBoundary resetKeys={[selectedId]}>...</ErrorBoundary>
```

## Hints

- Shallow-compare resetKeys arrays element by element in componentDidUpdate.
- Clearing state remounts children fresh — the throw must be gone or it re-crashes (correctly).
- The manual button and the key-based reset share one reset() method.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


