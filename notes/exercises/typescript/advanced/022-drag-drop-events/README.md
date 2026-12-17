
# TypeScript 022 - Drag & Drop: DragEvent Basics

> Track: TypeScript · Exercise 22 of 25 · Hints only - no solutions.

## Concept

HTML5 drag-and-drop uses DragEvent (a MouseEvent with dataTransfer). dragstart sets data, dragover must preventDefault to allow dropping, drop reads data. Types: DragEvent, DataTransfer (nullable!). admindash4's board/tree dragging is this API.

## Task

Write typed handlers: onDragStart(e: DragEvent, id: string) storing the id via e.dataTransfer?.setData("text/plain", id) and setting effectAllowed; onDragOver(e: DragEvent) preventDefault + dropEffect. Comment why dataTransfer can be null in the types.

## Starter snippet

```typescript
function onDragStart(e: DragEvent, id: string) {
  // TODO
}
function onDragOver(e: DragEvent) {
  // TODO
}
```

## Hints

- Optional chaining on dataTransfer is required by the types, not paranoia.
- Without preventDefault on dragover, drop never fires - a behavior fact, type-independent.

## Check yourself

Handlers compile; the allow-drop incantation is present and explained.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


