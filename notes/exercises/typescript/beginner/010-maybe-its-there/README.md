
# 010 — Maybe It's There

## Concept

Optional properties marked with a question mark in a type.

## Task

A hotel guest may or may not leave a nickname. Add an optional nickname property to a Guest interface, then create one guest with a nickname and one without — both should type-check.

## Starter

```typescript
interface Guest {
  name: string;
  room: number;
  // TODO: add an optional nickname
}
let guestA: Guest = { name: 'Ana', room: 12 }; let guestB: Guest = { name: 'Bo', room: 9 };
```

## Hints

- The question mark goes after the property name, before the colon.
- Optional means the property may be absent — not that it may hold any type.
- Reading an optional property gives a type that includes undefined.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


