
# 058 — Listening With the Right Ears

## Concept

HTMLElementEventMap giving per-event listener payload types.

## Task

Add 'keydown' and 'input' listeners to an input where the first handler reads event.key and the second reads event.currentTarget.value, both typed by the event map with zero annotations on the event parameter.

## Starter

```typescript
declare const box: HTMLInputElement;
// TODO: box.addEventListener('keydown', e => ...) and ('input', e => ...)
```

## Hints

- The literal event-name string selects the event type from the map automatically.
- currentTarget is typed to the element inside the listener; target is the looser one.
- Annotating e yourself would override the map — resist.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


