
# 028 — Unknown Parcel

## Concept

The unknown type accepts anything but forces a check before use.

## Task

A parcel arrives labeled unknown — it could be anything a sender posted. Write a function accepting unknown that returns its length if it is a string, its value if it is a number, and a fallback message otherwise.

## Starter

```typescript
function inspectParcel(parcel: unknown): string {
  // TODO: check the type before using the parcel
  return 'unidentified parcel';
}
```

## Hints

- Unlike any, unknown cannot be used until you narrow it.
- typeof checks work on unknown exactly as they do on unions.
- Each narrowed branch unlocks only that type's operations.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


