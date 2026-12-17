
# 062 — Dragging Without Drag Events

## Concept

Pointer events (pointerdown/move/up plus setPointerCapture) implement drag on elements and touch devices where HTML5 drag-and-drop does not reach.

## Task

Implement a minimal pointer-drag for a card: pointerdown captures the pointer and records the start offset, pointermove updates transform, pointerup releases capture and reports the final delta via a typed callback.

## Starter

```typescript
type DragHandlers = { onMove?: (dx: number, dy: number) => void; onEnd?: (dx: number, dy: number) => void };
function makeDraggable(el: HTMLElement, handlers: DragHandlers) { /* TODO */ }
```

## Hints

- el.setPointerCapture(e.pointerId) keeps move events flowing outside the element.
- PointerEvent has clientX/clientY like MouseEvent, plus pointerId and pointerType.
- Attach move/up listeners on the element itself once capture is set.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


