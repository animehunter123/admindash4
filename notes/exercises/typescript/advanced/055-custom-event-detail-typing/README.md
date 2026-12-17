
# 055 — CustomEvent<T>: Payloads With Types

## Concept

CustomEvent<T> types the detail payload; dispatching and listening with the same T keeps producer and consumer in sync.

## Task

Define type NodeSelected = CustomEvent<{ id: number }>, dispatch it from a row element after selection, and listen for it on a parent with an event handler parameter typed so event.detail.id is a number with no casts.

## Starter

```typescript
type NodeSelectedEvent = CustomEvent<{ id: number }>;
// TODO: dispatch new CustomEvent('node-selected', { detail: { id }, bubbles: true })
// TODO: addEventListener with a typed handler — discover what needs casting and comment it
```

## Hints

- addEventListener's built-in map lacks your custom name, so the handler type needs help.
- A small typed on() helper wrapping addEventListener is the reusable pattern.
- bubbles: true is what lets the parent hear a child's event at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


