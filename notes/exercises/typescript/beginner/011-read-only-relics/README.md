
# 011 — Read-Only Relics

## Concept

The readonly modifier prevents reassignment of a property after creation.

## Task

A museum relic's catalog id must never change, though its display room can. Write a Relic interface with a readonly id and a mutable room, create a relic, move its room, and note what the compiler says if you touch the id.

## Starter

```typescript
interface Relic {
  // TODO: make id readonly, leave room mutable
  id: string;
  room: number;
}
let vase: Relic = { id: 'REL-001', room: 3 };
```

## Hints

- readonly goes before the property name in the interface.
- readonly is a compile-time guard, not a runtime freeze.
- Changing room should compile; changing id should not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


