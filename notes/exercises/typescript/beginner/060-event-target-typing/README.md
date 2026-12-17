
# 060 — Event Target Typing

## Concept

event.currentTarget and typed handlers avoid unsafe casts when reading the element that fired an event.

## Task

An input's change handler should copy its value into a preview string. Write the handler with a properly typed event, read the value from the event's target in a type-safe way, and attach it.

## Starter

```typescript
let preview = '';
// TODO: write the change handler with a typed event
// TODO: attach it to #title-input
```

## Hints

- Change events on inputs use a specific event type tied to the element.
- currentTarget is typed more helpfully than target in handler signatures.
- A small assertion on the target is a common pragmatic fallback — know why you use it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


