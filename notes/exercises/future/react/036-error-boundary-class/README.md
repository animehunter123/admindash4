
# 036 — Your First Error Boundary

## Concept

Error boundaries are class components using getDerivedStateFromError and componentDidCatch to render fallback UI when children throw during render.

## Task

Write an ErrorBoundary class component and wrap a deliberately explosive Widget (throws when a 'detonate' prop is set): the rest of the page must survive, showing the boundary's fallback with the error message.

## Starter

```jsx
class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { /* TODO */ }
  componentDidCatch(error, info) { /* TODO: log */ }
  render() { /* TODO: fallback vs children */ }
}
```

## Hints

- getDerivedStateFromError returns { error } to switch to fallback.
- There is still no hook equivalent — class is required, by design of this exercise.
- Boundaries catch render/lifecycle errors in children, not event-handler errors.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


