
# 093 — Reordering the Tree by Drag

## Concept

List reorder = remove the dragged item and insert it at the drop index in one immutable update, with a visual insertion indicator driven by drag state.

## Task

Within ONE folder's child list, implement drag reorder: dragging a row shows a blue insertion line above/below neighbors based on pointer half, and dropping commits the new order to state — no cross-folder moves (that was the kanban exercise's job).

## Starter

```jsx
function FolderChildren({ items }) {
  const [list, setList] = useState(items);
  const [dropAt, setDropAt] = useState(null); // { index, where: 'before'|'after' }
  // TODO: drag handlers computing dropAt; drop performs splice-style reorder
  return <ul />;
}
```

## Hints

- Decide before/after from the pointer's Y within the hovered row (getBoundingClientRect).
- Reorder immutably: copy array, splice out, splice in, setList.
- Clear dropAt on dragEnd and on drop — stale lines are the classic leftover bug.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


