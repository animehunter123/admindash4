
# 099 — Assembling the admindash Shell

## Concept

A real app shell composes router, providers and layout so every page inherits nav, auth and theme without re-wiring.

## Task

Assemble everything into one App: ThemeProvider + AuthProvider + Router, the navbar layout with Outlet, routes for Home/Board/Widgets/Search/Admin (admin protected), and a footer — each earlier component dropped in unchanged.

## Starter

```jsx
function App() {
  return (<ThemeProvider><AuthProvider><BrowserRouter>
    {/* TODO: Routes with Navbar layout, protected admin, catch-all 404 */}
  </BrowserRouter></AuthProvider></ThemeProvider>);
}
```

## Hints

- Provider order: router inside auth/theme consumers that need hooks from them — draw the tree before coding.
- Components built earlier should drop in WITHOUT edits; if one cannot, note why in a comment.
- The catch-all 404 and ScrollToTop from earlier exercises belong here too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


