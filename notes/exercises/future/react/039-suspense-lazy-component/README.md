
# 039 — React.lazy and the Late Chart

## Concept

React.lazy + Suspense code-splits a component, showing fallback UI until its chunk loads.

## Task

Split a heavy Chart component out with React.lazy so it loads only when a 'Show chart' toggle is on, wrapped in Suspense with a skeleton fallback; the rest of the page must render instantly without it.

## Starter

```jsx
const Chart = lazy(() => import('./Chart'));
function Page() {
  const [show, setShow] = useState(false);
  // TODO: {show && <Suspense fallback={...}><Chart /></Suspense>}
  return <div />;
}
```

## Hints

- lazy takes a function returning a dynamic import() of a default export.
- Suspense must wrap the lazy component, somewhere above it.
- With a local fake Chart the load is instant — a small artificial delay makes the fallback visible.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


