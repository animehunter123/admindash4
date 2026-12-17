
# 096 — A Tiny Client Router

## Concept

History API routing maps location.pathname to views, using pushState for navigation and popstate for back/forward.

## Task

Build a three-route SPA router (/, /about, /items/:id) with a route table supporting one :param segment, link interception that preventDefaults and pushStates, a render function per route, and correct re-rendering on popstate. Unknown paths render a 404 view.

## Starter

```javascript
const routes = [
  { path: '/', view: () => 'Home' },
  // TODO: '/about' and '/items/:id'
];
// TODO: match(pathname) extracting params; navigate(); popstate handler
```

## Hints

- Match by splitting both pattern and path on '/' and comparing segment by segment.
- pushState does NOT fire popstate — call your render directly after pushing.
- Intercept only plain left-clicks on same-origin links; let modified clicks behave natively.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


