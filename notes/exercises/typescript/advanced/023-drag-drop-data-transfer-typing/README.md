
# TypeScript 023 - Drag & Drop: Drop, Types & Custom Data

> Track: TypeScript · Exercise 23 of 25 · Hints only - no solutions.

## Concept

Drop handlers read getData, inspect dataTransfer.types/files, and coordinate with app state (source id, target id). Typing the payload (parse + validate) prevents dragging foreign content into your board.

## Task

Write onDrop(e: DragEvent, targetId: number, move: (src: number, dst: number) => void): preventDefault, read a custom "application/x-node-id" or fall back to text/plain, parse to a number with validation, ignore invalid drops, call move(src, targetId). Also a dragend handler clearing a CSS class from currentTarget typed as HTMLElement.

## Starter snippet

```typescript
function onDrop(e: DragEvent, targetId: number, move: (src: number, dst: number) => void) {
  // TODO: preventDefault, read + validate id, call move
}
```

## Hints

- parseInt can yield NaN - validate Number.isNaN before calling move.
- Custom MIME types reduce accidental drops from outside the app; text/plain is the interoperable fallback.

## Check yourself

Invalid payloads are ignored without throwing; valid drop calls move once.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


