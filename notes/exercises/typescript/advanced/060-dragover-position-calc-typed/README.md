
# 060 — Before, After, or Inside?

## Concept

A dragover handler computes insertion position from the pointer's offset within the target rect (getBoundingClientRect) — pure geometry over typed DOM values.

## Task

Write dropPosition(e: DragEvent, el: HTMLElement): 'before' | 'after' | 'inside' using clientY against the element's rect thirds for folder rows (top/bottom quarters = before/after, middle = inside), and a dragover handler that preventDefaults and stores the result in dataset.

## Starter

```typescript
type DropPos = 'before' | 'after' | 'inside';
function dropPosition(e: DragEvent, el: HTMLElement): DropPos {
  const r = el.getBoundingClientRect();
  // TODO: (e.clientY - r.top) / r.height thresholds
}
```

## Hints

- No preventDefault on dragover means no drop event later — the classic trap.
- Return the literal union, not a string, so callers switch exhaustively.
- Storing position in dataset.dropPos makes the drop handler's read trivial.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


