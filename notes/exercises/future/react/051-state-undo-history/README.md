
# 051 — Undo with a History Stack

## Concept

Undo is state shaped as { past: [], present, future: [] }; actions push present onto past and clear future.

## Task

Give a text editor undo/redo: typing pushes history, Undo steps back, Redo steps forward, and typing after an undo discards the redo branch — mirroring admindash's undo toast behavior.

## Starter

```jsx
function useHistory(initial) {
  const [hist, setHist] = useState({ past: [], present: initial, future: [] });
  // TODO: set(newValue), undo(), redo() helpers
  return { value: hist.present /* ... */ };
}
```

## Hints

- set: past grows by old present, future resets to [].
- undo: present becomes past's last; old present leads the future.
- Disable buttons from past/future lengths — derived, not stored.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


