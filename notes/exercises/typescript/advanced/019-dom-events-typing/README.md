
# TypeScript 019 - DOM Event Typing

> Track: TypeScript · Exercise 19 of 25 · Hints only - no solutions.

## Concept

Events are typed per handler: MouseEvent, KeyboardEvent, InputEvent, and event.currentTarget typing differs from target. Correct types give you key/value without casts. admindash4's backslash/slash search shortcuts are KeyboardEvent handling.

## Task

Write handlers: an input handler reading the value (compare target vs currentTarget approaches in a comment), onKey(e: KeyboardEvent) checking e.key for shortcut keys, and a click handler using MouseEvent.

## Starter snippet

```typescript
function onKey(e: KeyboardEvent) {
  // TODO: handle when e.key is a shortcut key
}
// TODO: input + click handlers
```

## Hints

- addEventListener's callback parameter is inferred from the event name - let inference type it where possible.
- currentTarget is the element the listener is attached to; target can be a child.

## Check yourself

Handlers compile without any/unknown leaks; shortcut check works.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


