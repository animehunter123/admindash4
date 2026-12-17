
# 019 — useContext: Theme Without Drilling

## Concept

createContext + Provider publish a value to the whole subtree; useContext reads it without prop threading.

## Task

Create a ThemeContext ('light'/'dark' plus a toggle) provided at the app root, consumed by three nested components that never receive theme props, with a sensible default when no provider exists.

## Starter

```jsx
const ThemeContext = createContext({ theme: 'light', toggle: () => {} });
// TODO: App providing stateful theme; nested consumers using useContext
function Panel() { /* TODO: read context, style by theme */ }
```

## Hints

- The Provider's value should be an object you build in the provider component's state.
- Consumers call useContext(ThemeContext) — no props involved.
- Changing the context value re-renders all consumers; that is expected here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


