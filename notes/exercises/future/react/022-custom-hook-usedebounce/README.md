
# 022 — useDebounce for the Search Box

## Concept

A debounce hook delays a rapidly changing value until it settles, using an effect timeout cleaned up on each change.

## Task

Write useDebouncedValue(value, delayMs) with setTimeout in an effect, then wire it so a search input updates instantly on screen but the (pretend-expensive) results list only recomputes 300ms after typing stops.

## Starter

```jsx
function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value);
  // TODO: effect scheduling setDebounced(value) after delay, cleanup clears it
  return debounced;
}
```

## Hints

- The cleanup clearTimeout is what makes rapid typing collapse into one update.
- Deps are [value, delay].
- Keep the input bound to the raw value; only the results consume the debounced one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


