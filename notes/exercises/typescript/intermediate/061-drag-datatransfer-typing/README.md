
# 061 — Dragging Typed Baggage

## Concept

DragEvent and DataTransfer typing: setData/getData/effectAllowed.

## Task

Write onDragStart(e: DragEvent, nodeId: string) storing the id under 'application/x-ad4-node', and onDrop(e: DragEvent): string reading it back — the clipboard's stricter cousin, with MIME types for luggage tags.

## Starter

```typescript
// TODO: onDragStart(e: DragEvent, nodeId: string)
// TODO: onDrop(e: DragEvent): string — e.dataTransfer may be null
```

## Hints

- dataTransfer is DataTransfer | null on DragEvent — narrow before use.
- getData during dragover returns '' by design; the payload is only readable on drop.
- effectAllowed and dropEffect must agree or the browser silently refuses the drop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


