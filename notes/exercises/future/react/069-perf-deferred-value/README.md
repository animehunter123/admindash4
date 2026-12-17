
# 069 — useDeferredValue for the Chart

## Concept

useDeferredValue lags a value behind urgent renders, so expensive children render with a slightly stale value instead of blocking input.

## Task

A slider controls an expensive chart: render the chart from the deferred slider value so dragging stays fluid, and style the chart as 'catching up' whenever deferred !== current.

## Starter

```jsx
function SliderChart() {
  const [value, setValue] = useState(50);
  const deferred = useDeferredValue(value);
  // TODO: <ExpensiveChart value={deferred}/>; stale styling when deferred !== value
  return <div />;
}
```

## Hints

- The slider reads `value`; only the chart reads the deferred one.
- Memoize ExpensiveChart or the deferral cannot skip its renders.
- The stale check is a plain !== comparison during render.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


