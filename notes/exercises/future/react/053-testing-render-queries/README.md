
# 053 — Testing Library: Render and Ask

## Concept

render() mounts a component in tests; screen queries (getByRole/getByText) find elements the way users perceive them.

## Task

Write tests for a Counter component: it shows 0 initially, increments on button click, and the button is found by its role and accessible name — not by class or test id.

## Starter

```jsx
import { render, screen } from '@testing-library/react';
test('counter increments', () => {
  render(<Counter />);
  // TODO: getByRole('button', { name: /increment/i }), expect text 0
});
```

## Hints

- screen.getByRole('button', { name: ... }) is the preferred query.
- expect(screen.getByText('0')).toBeInTheDocument() needs the jest-dom matchers set up.
- Queries that throw when missing make good assertions by themselves.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


