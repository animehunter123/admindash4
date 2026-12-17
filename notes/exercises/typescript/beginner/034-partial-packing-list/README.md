
# 034 — Partial Packing List

## Concept

The Partial utility type makes every property of a type optional.

## Task

A trip packing list starts half-filled and gets completed later. Given a full Trip type, write an update function accepting Partial of it so callers can supply just the fields they have decided.

## Starter

```typescript
interface Trip { destination: string; days: number; budget: number; }
// TODO: type the patch parameter with Partial
function updateTrip(trip: Trip, patch): Trip {
  return { ...trip, ...patch };
}
```

## Hints

- Partial wraps a type in angle brackets, like Partial<Trip>.
- Partial changes optionality only — property types stay the same.
- Spreading the patch over the original is the usual merge pattern.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


