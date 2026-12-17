
# 047 — Drag States, Honestly Labeled

## Concept

Discriminated unions modeling drag-and-drop interaction states.

## Task

Model DragState as not-dragging, dragging (with nodeId and source tree), or dropping (with targetId), and write dragLabel(state) describing each — because a boolean isDragging plus three loose variables is how bugs breed.

## Starter

```typescript
type DragState =
  | { phase: 'idle' }
  | { phase: 'dragging'; nodeId: string; from: 'bookmarks' | 'admin' }
  | { phase: 'over'; targetId: string };
// TODO: dragLabel(state: DragState): string with exhaustive check
```

## Hints

- Each phase carries exactly the data valid in that phase — that is the whole design.
- Reuse your assertNever tripwire in the default branch.
- The 'from' field is itself a small literal union; keep it that way.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


