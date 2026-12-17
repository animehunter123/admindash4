
# 065 — Virtualizing the Thousand Rows

## Concept

Windowing renders only visible rows (plus overscan) inside a fixed-height scroll container, keeping DOM size constant.

## Task

Render a 10,000-item bookmark list with simple hand-rolled windowing: from scrollTop and row height compute the visible slice, render it offset inside a full-height spacer, and keep scrolling smooth.

## Starter

```jsx
function VirtualList({ items, rowHeight = 32, height = 400 }) {
  const [scrollTop, setScrollTop] = useState(0);
  // TODO: start = floor(scrollTop/rowHeight); slice; spacer div height items*rowHeight
  return <div style={{ height, overflowY: 'auto' }} onScroll={e => setScrollTop(e.target.scrollTop)} />;
}
```

## Hints

- Visible count = ceil(height / rowHeight) plus a couple of overscan rows each side.
- Inner spacer height = items.length * rowHeight; the slice is translated by start * rowHeight.
- Real apps use a library (react-window) — hand-rolling once teaches what it does.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


