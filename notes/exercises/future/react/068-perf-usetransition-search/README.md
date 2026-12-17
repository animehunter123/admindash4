
# 068 — useTransition: Keep Typing Smooth

## Concept

useTransition marks a state update as non-urgent, letting React keep urgent updates (the input) responsive while the expensive render lags behind.

## Task

A search input filtering 10,000 rows janks on every keystroke: wrap the results-state update in startTransition, show a subtle pending style via isPending, and keep the input itself updating instantly.

## Starter

```jsx
function BigSearch({ items }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(items);
  const [isPending, startTransition] = useTransition();
  // TODO: onChange sets query urgently, results inside startTransition
  return <div />;
}
```

## Hints

- Two states: the input's query (urgent) and the filtered results (transition).
- isPending dims the stale results instead of blanking them.
- Compare with the debounce exercise: different tool, different trade-off.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


