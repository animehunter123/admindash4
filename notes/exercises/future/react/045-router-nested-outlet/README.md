
# 045 — Nested Routes and the Outlet

## Concept

Child routes render into the parent route's <Outlet/>, sharing layout while swapping inner content.

## Task

Build a Settings section with its own sub-nav and nested routes (profile, preferences, danger zone) rendered inside the settings layout's Outlet, plus an index redirect to profile.

## Starter

```jsx
import { Routes, Route, Outlet, Navigate } from 'react-router-dom';
function SettingsLayout() {
  return <div>{/* sub-nav */}<Outlet /></div>;
}
// TODO: nested <Route path='settings' element={...}> children
```

## Hints

- Child paths are relative: 'profile', not '/settings/profile'.
- An index route with <Navigate to='profile' replace/> handles bare /settings.
- The sub-nav lives in the layout so it never remounts between children.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


