
# 059 — dataTransfer Is Always 'Maybe'

## Concept

DragEvent.dataTransfer is typed DataTransfer | null because some events and browsers lack it; every access needs a guard.

## Task

Write dragstart/dragend handlers for a node row that set the node id via dataTransfer with a null guard, set effectAllowed, and clear a dragging CSS class on dragend — no non-null assertions on dataTransfer.

## Starter

```typescript
row.addEventListener('dragstart', (e: DragEvent) => {
  const dt = e.dataTransfer;
  // TODO: guard dt, setData('text/plain', id), effectAllowed
});
```

## Hints

- if (!dt) return; is the honest guard — some drag events genuinely lack it.
- setData with a custom MIME type plus text/plain fallback is common practice.
- dragend fires on the source element even when the drop failed — class cleanup belongs there.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


