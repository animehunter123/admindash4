
# 061 — A Ghost Worth Dragging

## Concept

dataTransfer.setDragImage(element, x, y) replaces the default drag preview with a cloned element that must exist in the document to render.

## Task

On dragstart, clone the dragged row, style the clone as a compact badge showing the title, append it off-screen, pass it to setDragImage with centered offsets, and remove it on dragend.

## Starter

```typescript
// TODO: const ghost = row.cloneNode(true) as HTMLElement;
// position it off-screen, document.body.append(ghost), dt.setDragImage(ghost, ...)
```

## Hints

- cloneNode(true) returns Node — narrow it to HTMLElement before styling.
- An element not attached to the document renders as nothing in some browsers.
- Offsets are numbers in pixels from the ghost's top-left corner.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


