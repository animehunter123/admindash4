
# 071 — Expanding the Tree, Remembering State

## Concept

Expansion state lives as a Set of open folder ids held above the recursive renderer, passed down as props.

## Task

Add expand/collapse to the bookmark tree: clicking a folder toggles its id in an openIds Set held by the tree root, collapsed folders hide (not unmount-render) their children, and an 'Expand all' button opens every folder.

## Starter

```jsx
function BookmarkTree({ roots }) {
  const [openIds, setOpenIds] = useState(() => new Set());
  // TODO: toggle(id) building a NEW Set; pass openIds+toggle down recursively
  return <ul />;
}
```

## Hints

- State must be a new Set each toggle — mutating the old one will not re-render.
- Expand all = collect every folder id via a walk into one Set.
- Children render only when openIds.has(node.id) — collapsed subtrees cost nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


