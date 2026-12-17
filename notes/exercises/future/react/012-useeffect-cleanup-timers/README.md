
# 012 — Cleaning Up the Metronome

## Concept

An effect's returned cleanup function runs before re-runs and on unmount, preventing leaked timers and listeners.

## Task

Make a Metronome component ticking every second with setInterval, with a Start/Stop toggle and a parent that can unmount it — no interval may survive stopping or unmounting (prove it by watching the tick count freeze).

## Starter

```jsx
function Metronome() {
  const [on, setOn] = useState(false);
  const [ticks, setTicks] = useState(0);
  // TODO: effect starting the interval when on, with cleanup
  return <div>{ticks}</div>;
}
```

## Hints

- The effect should return () => clearInterval(id).
- Put `on` in the deps so toggling re-runs (and cleans up) the effect.
- A leaked interval keeps calling setTicks on an unmounted component — React used to warn about exactly that.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


