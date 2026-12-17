
# 014 — The Ref That Never Re-renders

## Concept

Changing ref.current does not trigger a render, making refs right for values you must remember but not display reactively.

## Task

Track how many times a button has EVER been clicked in a ref while a separate state counter shows clicks since the last reset — resetting the state must not touch the ref's lifetime total.

## Starter

```jsx
function ClickLedger() {
  const totalRef = useRef(0);
  const [sinceReset, setSinceReset] = useState(0);
  // TODO: click handler updating both; reset button for state only
  return <div>{sinceReset}</div>;
}
```

## Hints

- Increment totalRef.current directly in the handler — no setter exists.
- Displaying a ref's value requires reading it during render, knowing it may be stale on screen.
- If the total must update the UI instantly every click, that is state, not a ref — feel the boundary.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


