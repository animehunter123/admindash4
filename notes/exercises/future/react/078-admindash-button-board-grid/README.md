
# 078 — ButtonBoard Tiles in React

## Concept

A button board is a grid rendering of the same tree data: folders become groups of tiles, links become buttons, one data source feeding two views.

## Task

Render the bookmark tree as a ButtonBoard: each top-level folder is a section, its links are tiles (title + favicon-ish initial), clicking a tile 'opens' it, and a toggle switches between tree view and board view over the SAME state.

## Starter

```jsx
function ButtonBoard({ roots }) {
  // TODO: sections per folder, tiles per link; App holds view state 'tree'|'board'
  return <div className="button-board" />;
}
```

## Hints

- Both views consume identical data — no copying state between them.
- The tile's initial letter stands in for a favicon: title[0].toUpperCase().
- View toggle state lives in the parent that renders either view.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


