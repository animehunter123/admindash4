
# 041 — Routes: Pages Without Reloads

## Concept

React Router's BrowserRouter + Routes/Route map URL paths to elements, enabling SPA navigation.

## Task

Set up a mini admindash in React Router: routes for Home (/), Board (/board) and Widgets (/widgets), a nav bar of Links shared by all pages via a layout route, and client-side navigation with no full reloads.

## Starter

```jsx
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
// TODO: Layout with nav + <Outlet/>; Routes nesting the three pages
function App() { return <BrowserRouter>{/* TODO */}</BrowserRouter>; }
```

## Hints

- A layout route with path='/' and an <Outlet/> renders children inside shared chrome.
- Link to= replaces <a href=> for client-side nav.
- Index routes (index prop) render at the parent's exact path.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


