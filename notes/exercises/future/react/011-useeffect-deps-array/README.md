
# 011 — The Dependency Array Detective

## Concept

useEffect re-runs when any value in its dependency array changes between renders; omitting a used value causes stale closures.

## Task

Build a Greeter that logs 'Hello, <name>!' to the console whenever the name prop changes — and pointedly NOT when an unrelated counter in the same component changes. Break it once by emptying the deps array, observe the stale greeting, then fix it.

## Starter

```jsx
function Greeter({ name }) {
  const [ticks, setTicks] = useState(0);
  // TODO: useEffect logging the greeting, with correct deps
  return <button onClick={() => setTicks(t => t + 1)}>tick {ticks}</button>;
}
```

## Hints

- Every reactive value the effect reads belongs in the deps array.
- The counter is the control experiment: if logging follows it, deps are wrong.
- The lint rule exhaustive-deps exists precisely for this bug.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


