
# 023 — useLocalStorage: State That Survives

## Concept

A hook syncing state with localStorage initializes lazily from storage and writes through on every change.

## Task

Build useLocalStorage(key, initialValue) storing JSON, use it for a 'nickname' setting, and make a second component with the same key reflect changes after reload (and handle corrupt stored JSON without crashing).

## Starter

```jsx
function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => { /* TODO: lazy read + JSON.parse in try/catch */ });
  // TODO: effect writing JSON.stringify(value) on change
  return [value, setValue];
}
```

## Hints

- Lazy initializer: useState(() => ...) so storage is read once, not per render.
- Wrap parse in try/catch and fall back to initialValue.
- The write effect deps are [key, value].

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


