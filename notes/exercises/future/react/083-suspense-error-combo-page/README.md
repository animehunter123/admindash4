
# 083 — Suspense + Boundary: The Full Page

## Concept

Production data pages wrap lazy/async regions in BOTH an error boundary (failure) and Suspense (pending), each with distinct fallback UI.

## Task

Assemble a widgets page where each widget panel is lazy-loaded inside its own Suspense + error boundary pair: one widget is slow (skeleton), one throws (error fallback with retry), the rest render — all simultaneously true on one page.

## Starter

```jsx
function WidgetPanel({ loader }) {
  return (<ErrorBoundary fallback={<p>Widget failed. <button>Retry</button></p>}>
    <Suspense fallback={<p>Loading widget…</p>}>{/* TODO: lazy widget */}</Suspense>
  </ErrorBoundary>);
}
```

## Hints

- Boundary OUTSIDE Suspense is the conventional nesting.
- Retry needs the boundary reset pattern from the earlier exercise.
- Give each fallback the widget's name so the page stays informative.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


