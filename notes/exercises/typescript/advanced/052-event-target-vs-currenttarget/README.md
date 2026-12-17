
# 052 — target Is a Liar, currentTarget Is Not

## Concept

event.target is the deepest element hit (typed as EventTarget | null in generic handlers) while currentTarget is the element the listener is attached to.

## Task

Attach a click handler to a <ul> of node rows that reads the row id from currentTarget-safe code and the clicked button via target with an instanceof HTMLButtonElement check, typing the handler as (e: MouseEvent) => void explicitly.

## Starter

```typescript
const list = document.querySelector<HTMLUListElement>('#nodes')!;
list.addEventListener('click', (e: MouseEvent) => {
  // TODO: currentTarget for the list, target + instanceof for the button
});
```

## Hints

- Inside an arrow handler, e.currentTarget is typed from the addEventListener overload.
- Casting target with as is the smell; instanceof narrowing is the fix.
- Delegation (one listener, many rows) is why this distinction matters.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


