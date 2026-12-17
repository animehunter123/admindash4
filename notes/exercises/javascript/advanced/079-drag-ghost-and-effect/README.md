
# 079 — Drag Ghost and Drop Effect

## Concept

setDragImage customizes the drag preview; dropEffect/effectAllowed negotiate copy vs move during dragover.

## Task

Make list items draggable with a custom drag ghost (a styled clone positioned offscreen before setDragImage), set effectAllowed='copyMove' at dragstart, and have two drop targets — a copy bin and a move bin — set dropEffect from the keys/target and act accordingly on drop.

## Starter

```javascript
item.addEventListener('dragstart', (e) => {
  // TODO: build ghost element, e.dataTransfer.setDragImage(ghost, 10, 10)
  // TODO: set effectAllowed and the item id
});
// TODO: bins set dropEffect on dragover and handle drop differently
```

## Hints

- The ghost element must be in the document (positioned offscreen) when setDragImage snapshots it; remove it right after.
- dropEffect chosen in dragover must be compatible with effectAllowed or the drop is refused.
- Read the dragged id in drop via getData — it is unavailable during dragover by design.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


