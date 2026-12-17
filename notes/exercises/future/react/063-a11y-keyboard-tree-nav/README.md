
# 063 — Keyboard Through the Tree

## Concept

Interactive trees need roving focus/arrow-key support and visible focus styles; every action must be reachable without a mouse.

## Task

Make a folder list keyboard-operable: items are focusable buttons, ArrowUp/Down move between them, Enter expands/collapses, and a clear :focus-visible outline shows position — mouse clicks keep working too.

## Starter

```jsx
function FolderList({ folders }) {
  const [focusIdx, setFocusIdx] = useState(0);
  // TODO: onKeyDown handling Arrow keys; tabIndex roving (0 for focused, -1 others)
  return <ul>{folders.map(f => <li key={f.id}>{f.name}</li>)}</ul>;
}
```

## Hints

- Roving tabindex: only the active item is tabIndex 0, arrows move the active one.
- Handle keys on the list container and call focus() on the new item via refs or event targets.
- Never remove the focus outline without replacing it with a visible alternative.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


