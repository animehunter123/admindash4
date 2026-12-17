
# 066 — Splitting Routes, Not Hairs

## Concept

Lazy-loading route components splits the bundle per page, so the board's code is not downloaded on the home page.

## Task

Convert the mini-admindash router so Board and Widgets are React.lazy route elements each under their own Suspense fallback, and describe (in comments) which chunks a first visit to Home now avoids.

## Starter

```jsx
const BoardPage = lazy(() => import('./BoardPage'));
// TODO: Routes with element={<Suspense fallback={...}><BoardPage/></Suspense>}
function App() { return <BrowserRouter>{/* ... */}</BrowserRouter>; }
```

## Hints

- Lazy at the route level is the highest-value split point.
- Each lazy route needs Suspense somewhere above its element.
- Keep the layout/nav eager — chrome should never skeleton-flash.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


