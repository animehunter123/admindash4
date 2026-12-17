
# 057 — Testing Routes with MemoryRouter

## Concept

MemoryRouter controls the initial URL in tests, letting you render a route directly without a browser history.

## Task

Test the bookmark detail route: render the app inside MemoryRouter at /bookmarks/42 and assert the right bookmark renders; render at /bookmarks/999 and assert the not-found message.

## Starter

```jsx
import { MemoryRouter } from 'react-router-dom';
test('detail route', () => {
  render(<MemoryRouter initialEntries={['/bookmarks/42']}><App /></MemoryRouter>);
  // TODO: assertions for found and not-found cases
});
```

## Hints

- initialEntries sets the starting URL stack.
- The component under test must not ALSO render a BrowserRouter — hoist routers to the app root.
- Assert on rendered content, not on the URL, where possible.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


