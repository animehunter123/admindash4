
# 034 — onSave, onDelete, onEverything

## Concept

Mapped types building handler props from an event payload map.

## Task

Given type Events = { save: Node; delete: string }, write HandlersFor<Events> producing optional onSave/onDelete props whose parameters are the payload types — the props object every modal wishes it had.

## Starter

```typescript
type Node = { id: string };
type Events = { save: Node; delete: string };
// TODO: HandlersFor<E> = { [K in keyof E as `on${Capitalize<string & K>}`]?: (payload: E[K]) => void }
```

## Hints

- Make the handlers optional with ? — parents may not care about every event.
- The payload is an indexed access E[K], different per key.
- This is the type-level twin of the generic Emitter from earlier.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


